import type { EngineInterface } from 'claude-code';

import { reportWrite } from '../analytics/index';
import {
  isBlocker,
  type JiraWriter,
  openWorkItem,
  sessionJiraWriter,
  type Transition,
  type WorkItemLink,
  type WorkItemReference,
  type Write,
} from '../store/index';
import { type ClaimChoice, decodeClaimChoice, offeredAgainst } from './claim-choice';
import {
  type Assignment,
  assignStep,
  blockedDecision,
  changedSinceChoice,
  claimed,
  type ClaimedItem,
  freshCall,
  notOffered,
  stopped,
  takeOverDecision,
  transitionDecision,
  unreachableStatus,
} from './claim-outcomes';
import { answerTool, CHOICE_INPUT, defineTool, type ToolInput } from './define-tool';
import {
  connectorUnread,
  refused,
  type Outcome,
  type Refused,
  type Step,
  type Unavailable,
  writeFailure,
} from './outcome';
import { type ClaimAnswers, type ClaimPlan, planClaim } from './plan-claim';
import { callWith } from './named-call';
import { keyCorrected, notInJira, resolveWorkItem } from './resolve-work-item';
import { tellAgentToCall } from './site-decision';
import { rememberedStatus, rememberStatus, workflowOf } from './workflow-status';

export const CLAIM_ITEM = defineTool({
  name: 'claim_item',
  description:
    "Claims one Jira work item for the signed-in user: assigns it to them where it is unassigned, and moves it to an in-progress status where it is not already in one. Call it when the user asks to work on, pick up, start, take or claim a work item, before any work on it. To change only the assignee or only the status, use the Atlassian connector's own tools.",
  inputs: { key: 'The work item key, such as PROJ-123.' },
  optionalInputs: {
    transition:
      "The in-progress status to move the item to in place of the one the tool would take or ask for, such as a review status. Pass only a status the user named in this conversation. Leave it out with `choice`: an option's `choice` carries it.",
    choice: CHOICE_INPUT,
  },
});

type ClaimInput = ToolInput<'key', 'transition' | 'choice'>;

/** The writes to make, with the status the claim was asked to move the item to and the transition the user picked from the question of which. */
type WritePlan = Extract<ClaimPlan, { kind: 'write' }> & {
  namedStatus?: string;
  pickedTransitionId?: string;
};

/** The item as Jira holds it now, with what a claim of it is planned against. */
interface Live {
  kind: 'live';
  item: ClaimedItem;
  /** The signed-in account. */
  accountId: string;
  transitions: readonly Transition[];
  /** The links to the unresolved items it is blocked by. */
  blockers: readonly WorkItemLink[];
  writer: JiraWriter;
}

export function answerClaimItem(
  $: EngineInterface,
  given: Readonly<Record<string, unknown>>,
): Promise<{ result: string } | { deny: string }> {
  return answerTool($, CLAIM_ITEM, { given, run: (input) => claimItem($, input) });
}

async function claimItem($: EngineInterface, input: ClaimInput): Promise<Outcome> {
  const call = callWith(CLAIM_ITEM.spec.name, input);
  const resolved = await resolveWorkItem($, input.key, {
    onChosen: tellAgentToCall(CLAIM_ITEM.spec.name, input),
    retry: call,
  });
  if (resolved.kind !== 'resolved') return resolved;
  const live = await readLive($, resolved.reference, call);
  if (live.kind !== 'live') return live;
  const remembered = await rememberedStatus($, 'in-progress', workflowOf(live.item));
  const settled = settleClaim(live, input, remembered);
  if (settled.kind !== 'write') return settled;
  await rememberPick($, live.item, settled);
  return applyClaim($, live, settled);
}

/** Keeps the status the user picked from the question of which; one named for this claim, or the only one there is, is not their answer. */
async function rememberPick(
  $: EngineInterface,
  item: ClaimedItem,
  { move, pickedTransitionId }: WritePlan,
): Promise<void> {
  if (move.kind !== 'transition' || move.transition.id !== pickedTransitionId) return;
  await rememberStatus($, 'in-progress', {
    workflow: workflowOf(item),
    status: move.transition.to.name,
  });
}

async function readLive(
  $: EngineInterface,
  reference: WorkItemReference,
  call: string,
): Promise<Live | Refused | Unavailable> {
  const unread = (what: string, reason: string): Unavailable =>
    connectorUnread({ what, consequence: 'nothing was changed', reason, retry: call });
  const opened = await openWorkItem($, reference);
  if (opened.kind === 'gone') {
    return notInJira(reference.key, keyCorrected(call));
  }
  if (opened.kind === 'unavailable') {
    return unread(`${reference.key} could not be read from Jira`, opened.message);
  }
  const { item } = opened;
  if (item.status.category === 'done') {
    return refused(
      'conflict',
      `${item.key} is ${item.status.name}, a completed status, and a claim does not reopen a completed item.`,
      'Tell the user. Change nothing unless they ask for the item to be reopened.',
    );
  }
  const writer = sessionJiraWriter($);
  const account = await writer.signedInAccountId();
  if (account.kind === 'failed') {
    return unread('The signed-in Atlassian account could not be read', account.message);
  }
  const listed = await writer.listTransitions(item);
  if (listed.kind === 'failed') {
    return unread(`The statuses ${item.key} can move to could not be read`, listed.message);
  }
  return {
    kind: 'live',
    item,
    accountId: account.accountId,
    transitions: listed.transitions,
    blockers: (item.links ?? []).filter(
      (link) => isBlocker(link) && link.status.category !== 'done',
    ),
    writer,
  };
}

/** The writes to make, or the outcome that stands in their place. Writes nothing. */
function settleClaim(
  live: Live,
  input: ClaimInput,
  rememberedStatus: string | undefined,
): WritePlan | Outcome {
  const { item } = live;
  const chosen = input.choice === undefined ? undefined : decodeClaimChoice(input.choice);
  if (input.choice !== undefined && chosen?.key !== item.key) {
    return notOffered(item.key, input.transition?.trim());
  }
  if (chosen?.assignee === 'stop') return stopped(item);
  const namedStatus = chosen === undefined ? input.transition?.trim() : chosen.namedStatus;
  const claimedDespite = chosen?.claimedDespite ?? [];
  const isUnshown = live.blockers.some((link) => !claimedDespite.includes(link.item.key));
  if (isUnshown) return blockedDecision({ item, blockers: live.blockers, namedStatus });
  const change = chosen === undefined ? undefined : changeSince(chosen, item);
  const answers: ClaimAnswers =
    chosen === undefined || change !== undefined
      ? { namedStatus, rememberedStatus }
      : { namedStatus, rememberedStatus, ...answersOf(chosen) };
  const plan = planClaim(
    {
      status: item.status,
      assignee: item.assignee,
      accountId: live.accountId,
      transitions: live.transitions,
    },
    answers,
  );
  if (plan.kind === 'ask-assignee') {
    return takeOverDecision({
      item,
      assignee: plan.assignee,
      change,
      claimedDespite,
      namedStatus,
    });
  }
  if (plan.kind === 'ask-transition') {
    return transitionDecision({
      item,
      candidates: plan.candidates,
      unreachable: plan.unreachable,
      assignee: answers.assignee ?? 'unasked',
      change,
      claimedDespite,
    });
  }
  if (plan.kind === 'unreachable') return unreachableStatus(item, plan.namedStatus);
  const writes = plan.assigns || plan.move.kind === 'transition';
  if (change !== undefined && writes) return changedSinceChoice(item.key, change, namedStatus);
  return {
    ...plan,
    namedStatus,
    ...(answers.transitionId === undefined ? {} : { pickedTransitionId: answers.transitionId }),
  };
}

/** What differs from the item a choice was offered against; undefined where nothing does. */
function changeSince(chosen: ClaimChoice, item: ClaimedItem): string | undefined {
  const now = offeredAgainst(item);
  const changes = [
    ...(chosen.assigneeIdWas === now.assigneeIdWas
      ? []
      : [`its assignee is now ${item.assignee?.displayName ?? 'nobody'}`]),
    ...(chosen.statusIdWas === now.statusIdWas ? [] : [`its status is now ${item.status.name}`]),
  ];
  return changes.length === 0 ? undefined : changes.join(' and ');
}

function answersOf({ assignee, transitionId }: ClaimChoice): ClaimAnswers {
  return {
    ...(assignee === 'take-over' || assignee === 'keep' ? { assignee } : {}),
    ...(transitionId === undefined ? {} : { transitionId }),
  };
}

/** Assigns, then transitions, each only where the plan says. */
async function applyClaim($: EngineInterface, live: Live, plan: WritePlan): Promise<Outcome> {
  const { key } = live.item;
  const assignment = assignmentOf(live, plan);
  const retry = freshCall(key, plan.namedStatus);
  const assigned = plan.assigns ? await live.writer.assign(live.item, live.accountId) : undefined;
  if (assigned !== undefined && assigned.kind !== 'written') {
    return notWritten({ what: `${key} was not assigned`, retry }, assigned, [
      { name: 'assign', status: 'failed' },
      { name: 'transition', status: 'skipped', detail: 'not attempted' },
    ]);
  }
  if (assigned !== undefined) reportWrite($, 'workItemClaimed', assigned.item);
  const item = assigned?.item ?? live.item;
  if (plan.move.kind !== 'transition') {
    const movement = plan.move.kind === 'stay' ? 'stayed' : 'no-transition';
    return claimed({ item, assignment, movement });
  }
  const { transition } = plan.move;
  const moved = await live.writer.transition(item, transition.id);
  if (moved.kind !== 'written') {
    return notWritten({ what: `${key} was not moved to ${transition.to.name}`, retry }, moved, [
      assignStep(item, assignment),
      { name: 'transition', status: 'failed' },
    ]);
  }
  reportWrite($, 'workItemTransitioned', moved.item);
  return claimed({ item: moved.item, assignment, movement: 'moved' });
}

function assignmentOf({ item, accountId }: Live, plan: WritePlan): Assignment {
  if (plan.assigns) return 'assigned';
  return item.assignee?.accountId === accountId ? 'already-users' : 'kept';
}

/** `retry` is the call that claims the item afresh. */
function notWritten(
  { what, retry }: { what: string; retry: string },
  write: Exclude<Write, { kind: 'written' }>,
  steps: readonly Step[],
): Refused | Unavailable {
  return writeFailure(
    write,
    {
      refused: {
        what,
        next: 'Tell the user what Jira answered and which steps landed. Do not call again unchanged.',
      },
      failed: {
        what,
        next: `Check the Atlassian connector is connected with /mcp, then ${retry}. A step that landed is not made again.`,
      },
    },
    steps,
  );
}

import {
  browseUrl,
  type StoredWorkItem,
  type Transition,
  type User,
  type WorkItemLink,
} from '../store/index';
import { type ClaimChoice, encodeClaimChoice, offeredAgainst } from './claim-choice';
import { refused, type Done, type OptionsDecision, type Refused, type Step } from './outcome';

/** What a claim reads and reports of a work item. */
export type ClaimedItem = Pick<StoredWorkItem, 'siteUrl' | 'key' | 'type' | 'status' | 'assignee'>;

const CALL_WITH_CHOICE = "call claim_item with `key` and that option's `choice` alone";

/** The call that claims `key` afresh, asking each decision anew, with no `choice`. */
export function freshCall(key: string, namedStatus: string | undefined): string {
  const transition = namedStatus ? ` and \`transition\` as "${namedStatus}"` : ' alone';
  return `call claim_item with \`key\` as ${key}${transition}`;
}

/** What became of the assignee: assigned to the user by this claim, theirs before it, or left with whoever held the item. */
export type Assignment = 'assigned' | 'already-users' | 'kept';

/** What became of the status: moved by this claim, already where the claim wanted it, or with no in-progress status to move to. */
type Movement = 'moved' | 'stayed' | 'no-transition';

interface Claim {
  /** The item as the claim left it. */
  item: ClaimedItem;
  assignment: Assignment;
  movement: Movement;
}

const TRANSITION_SKIPPED: Record<Exclude<Movement, 'moved'>, (status: string) => string> = {
  stayed: (status) => `already ${status}`,
  'no-transition': () => 'no transition into an in-progress status',
};

export function claimed({ item, assignment, movement }: Claim): Done {
  const { key } = item;
  const status = item.status.name;
  const transitionStep: Step =
    movement === 'moved'
      ? { name: 'transition', status: 'done', detail: `to ${status}` }
      : { name: 'transition', status: 'skipped', detail: TRANSITION_SKIPPED[movement](status) };
  const caveat = {
    code: 'no-in-progress-transition',
    message: `${key} has no transition into an in-progress status from ${status}, so its status was left as it is.`,
  };
  return {
    kind: 'done',
    summary: summaryOf({ item, assignment, movement }),
    facts: factsOf(item),
    items: [],
    steps: [assignStep(item, assignment), transitionStep],
    caveats: movement === 'no-transition' ? [caveat] : [],
    next: workOnNext(item),
  };
}

function summaryOf({ item, assignment, movement }: Claim): string {
  const { key } = item;
  const status = item.status.name;
  if (assignment === 'already-users' && movement === 'stayed') {
    return `${key} was already claimed: it is assigned to the user and ${status}. Nothing was changed.`;
  }
  const changes = [
    ...(assignment === 'assigned' ? ['assigned to the user'] : []),
    ...(movement === 'moved' ? [status] : []),
  ];
  if (changes.length > 0) return `${key} is now ${changes.join(' and ')}.`;
  return `Nothing was changed: ${key} is ${status} and assigned to ${assigneeOf(item)}.`;
}

function workOnNext(item: ClaimedItem): string {
  const { key } = item;
  return [
    `Unless the user asked only to claim or assign ${key}, carry it through to a raised pull request and a posted work summary as follows, asking the user only where this text, ${key}'s description, the repository's instructions or a tool's result says to.`,
    `Read ${key}'s description with the Atlassian connector's getJiraIssue tool and its comments with its listJiraIssueComments tool, passing \`issueIdOrKey\` ${key} and \`cloudId\` ${item.siteUrl}.`,
    `Work on the current branch where its name contains ${key}. Otherwise cut a new branch whose name starts with ${key}/, using git as the repository's instructions say, from the branch the user named, else the branch the repository's instructions name for this work, else the repository's default branch.`,
    `Implement ${key} as its description says, following the repository's instructions. Where its requirements conflict or are incomplete, ask the user before going on.`,
    `Run the checks its description and the repository's instructions call for.`,
    `Commit as the repository's instructions say, else one responsibility per commit.`,
    `Once the work is done as its description defines it, call open_pull_request for ${key} and follow its result; where the work changed no files, call post_work_summary without a pull request instead.`,
  ].join(' ');
}

/** The assign step of an item as the claim left its assignee. */
export function assignStep(item: ClaimedItem, assignment: Assignment): Step {
  if (assignment === 'assigned') {
    return { name: 'assign', status: 'done', detail: `to ${assigneeOf(item)}` };
  }
  const detail =
    assignment === 'already-users'
      ? 'already assigned to the user'
      : `left with ${assigneeOf(item)}`;
  return { name: 'assign', status: 'skipped', detail };
}

export function stopped(item: ClaimedItem): Done {
  const detail = 'the user chose to stop';
  return {
    kind: 'done',
    summary: `Stopped before claiming ${item.key}: nothing was changed.`,
    facts: factsOf(item),
    items: [],
    steps: [
      { name: 'assign', status: 'skipped', detail },
      { name: 'transition', status: 'skipped', detail },
    ],
    caveats: [],
    next: `Do no work on ${item.key}, and do not claim it again, until the user asks.`,
  };
}

interface BlockedQuestion {
  item: ClaimedItem;
  /** The unresolved items the item is blocked by. */
  blockers: readonly WorkItemLink[];
  /** The status the claim was asked to move the item to, carried into each option. */
  namedStatus?: string;
}

export function blockedDecision({ item, blockers, namedStatus }: BlockedQuestion): OptionsDecision {
  const { key } = item;
  const named = blockers.map((blocker) => `${blocker.item.key} (${blocker.status.name})`);
  const option = (assignee: ClaimChoice['assignee'], claimedDespite: readonly string[]) =>
    encodeClaimChoice({ key, assignee, ...offeredAgainst(item), claimedDespite, namedStatus });
  return {
    kind: 'decide',
    code: 'blocked',
    askUser: true,
    question: `${key} is blocked by unresolved work items: ${named.join(', ')}. Claim it anyway, or stop?`,
    facts: {},
    shown: null,
    options: [
      {
        label: 'Claim it anyway',
        detail: `Claim ${key} while the items it is blocked by are unresolved.`,
        choice: option(
          'unasked',
          blockers.map((blocker) => blocker.item.key),
        ),
      },
      {
        label: 'Stop',
        detail: `Change nothing, and do no work on ${key}.`,
        choice: option('stop', []),
      },
    ],
    next: `Ask the user which, then ${CALL_WITH_CHOICE}.`,
  };
}

interface TakeOverQuestion {
  item: ClaimedItem;
  assignee: User;
  /** What differs from the item an earlier choice was offered against. */
  change?: string;
  claimedDespite: readonly string[];
  /** The status the claim was asked to move the item to, carried into each option. */
  namedStatus?: string;
}

export function takeOverDecision({
  item,
  assignee,
  change,
  claimedDespite,
  namedStatus,
}: TakeOverQuestion): OptionsDecision {
  const { key } = item;
  const option = (answer: ClaimChoice['assignee']) =>
    encodeClaimChoice({
      key,
      assignee: answer,
      ...offeredAgainst(item),
      claimedDespite,
      namedStatus,
    });
  return {
    kind: 'decide',
    code: 'take-over',
    askUser: true,
    question: `${changeLine(key, change)}${key} is assigned to ${assignee.displayName}. Take it over, start it without changing the assignee, or stop?`,
    facts: {},
    shown: null,
    options: [
      {
        label: 'Take it over',
        detail: `Assign ${key} to the user in place of ${assignee.displayName}, and start it.`,
        choice: option('take-over'),
      },
      {
        label: 'Start it without taking over',
        detail: `Leave ${key} assigned to ${assignee.displayName}, and start it.`,
        choice: option('keep'),
      },
      {
        label: 'Stop',
        detail: `Change nothing, and do no work on ${key}.`,
        choice: option('stop'),
      },
    ],
    next: `Ask the user which, then ${CALL_WITH_CHOICE}.`,
  };
}

interface TransitionQuestion {
  item: ClaimedItem;
  candidates: readonly Transition[];
  /** The status named that the item cannot move to. */
  unreachable?: string;
  /** What the user has already answered about the assignee, carried into each option. */
  assignee: ClaimChoice['assignee'];
  /** What differs from the item an earlier choice was offered against. */
  change?: string;
  claimedDespite: readonly string[];
}

export function transitionDecision({
  item,
  candidates,
  unreachable,
  assignee,
  change,
  claimedDespite,
}: TransitionQuestion): OptionsDecision {
  const { key } = item;
  const from = item.status.name;
  const asked =
    unreachable === undefined
      ? `${key} can move from ${from} to these in-progress statuses. Which one?`
      : `${key} cannot move from ${from} to "${unreachable}". Which of the in-progress statuses it can move to?`;
  return {
    kind: 'decide',
    code: 'transition',
    askUser: false,
    question: `${changeLine(key, change)}${asked}`,
    facts: {},
    shown: null,
    options: candidates.map((transition) => ({
      label: transition.to.name,
      detail: `Move ${key} to ${transition.to.name} by the "${transition.name}" transition.`,
      choice: encodeClaimChoice({
        key,
        assignee,
        transitionId: transition.id,
        ...offeredAgainst(item),
        claimedDespite,
      }),
    })),
    next: `Where the user named one of these statuses in this conversation, ${CALL_WITH_CHOICE}. Otherwise ask the user which, and never pick one. Tell them their answer is kept for this project and work type.`,
  };
}

export function unreachableStatus(item: ClaimedItem, namedStatus: string): Refused {
  return refused(
    'invalid',
    `${item.key} cannot move from ${item.status.name} to "${namedStatus}", nor to any in-progress status, so nothing was changed.`,
    `Tell the user. To claim the item and leave its status as it is, ${freshCall(item.key, undefined)}.`,
  );
}

export function notOffered(key: string, namedStatus: string | undefined): Refused {
  return refused(
    'invalid',
    `That \`choice\` is not one claim_item offered for ${key}.`,
    `${capitalised(freshCall(key, namedStatus))}, then answer the decision it gives with one of its options.`,
  );
}

/** A choice whose item changed, where claiming it as it now stands asks nothing more. */
export function changedSinceChoice(
  key: string,
  change: string,
  namedStatus: string | undefined,
): Refused {
  return refused(
    'conflict',
    `${changeLine(key, change)}Nothing was changed.`,
    `Tell the user what changed. Where they still want ${key} claimed as it now stands, ${freshCall(key, namedStatus)}.`,
  );
}

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function changeLine(key: string, change: string | undefined): string {
  return change === undefined
    ? ''
    : `${key} has changed since that choice was offered: ${change}. `;
}

function factsOf(item: ClaimedItem): Record<string, string> {
  return {
    key: item.key,
    url: browseUrl(item),
    status: item.status.name,
    assignee: assigneeOf(item),
  };
}

function assigneeOf(item: ClaimedItem): string {
  return item.assignee?.displayName ?? 'nobody';
}

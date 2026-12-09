import type { EngineInterface } from 'claude-code';

import { closeTextReview, showTextReview } from '../pane/index';
import { loadReviewSettings, postSummary, type Moved, type Posted } from '../publish/index';
import {
  openWorkItem,
  sessionJiraWriter,
  type StoredWorkItem,
  type Transition,
  type WorkItemReference,
  browseUrl,
} from '../store/index';
import { renderDocument } from '../template/index';
import type { HeldSummary, SummaryMove } from '../types';
import type { FieldFault } from '../template/index';
import { answerTool, defineTool, type ToolInput } from './define-tool';
import { checkDraftValues, faultText } from './draft-template';
import { pickTemplate } from './pick-template';
import {
  connectorUnread,
  refused,
  type Done,
  type Outcome,
  type Refused,
  type Step,
  type Unavailable,
  writeFailure,
} from './outcome';
import { planReviewMove, type ReviewMove } from './plan-review-move';
import { keyCorrected, notInJira, resolveWorkItem } from './resolve-work-item';
import { tellAgentToCall } from './site-decision';
import { rememberedStatus, rememberStatus, workflowOf } from './workflow-status';
import {
  choiceOn,
  notOffered,
  redraftCall,
  standingOf,
  waitsOnApproval,
  whenChangesAsked,
} from './draft-choice';
import { callWith, callWithoutChoice } from './named-call';

export const POST_WORK_SUMMARY = defineTool({
  name: 'post_work_summary',
  description:
    "Posts the summary of the work done on one Jira work item as a comment laid out from the comment template in force, putting it to the user for approval where their setting asks for a review, and moves the item to its review status where a pull request is given. Call it when the user asks to post a work item's writeback or work summary, and once open_pull_request has raised the pull request, or you raised it, when they asked to publish its changes or to work on the item, with the fields show_template lists for the comment kind. To post a comment that is not a work summary, or to change only the status, use the Atlassian connector's own tools.",
  inputs: { key: 'The work item key, such as PROJ-123.' },
  optionalInputs: {
    pull_request:
      "The pull request's URL. Without it the comment has no pull request line and the item's status stays as it is.",
    template:
      "The comment template's name, as list_templates gives it. Without it the tool uses the one template in force, and refuses where several are.",
    choice:
      "An option's `choice`, or the `choice` in the call this tool's last answer named, copied verbatim. Leave it out otherwise.",
  },
  fieldValueInputs: {
    fields:
      'Each field show_template lists for the template, by its name, to its value: one text for prose, a list of texts for bullets, and a list of "<label>: <value>" texts for labelled. Without it a template with a required field is refused.',
  },
});

const TOOL = POST_WORK_SUMMARY.spec.name;

type PostInput = ToolInput<'key', 'pull_request' | 'template' | 'choice', 'fields'>;

export function answerPostWorkSummary(
  $: EngineInterface,
  given: Readonly<Record<string, unknown>>,
): Promise<{ result: string } | { deny: string }> {
  return answerTool($, POST_WORK_SUMMARY, { given, run: (input) => postWorkSummary($, input) });
}

/** The comment laid out and checked against the item as Jira holds it now, with nothing yet asked or written. */
interface Summary {
  kind: 'summary';
  item: StoredWorkItem;
  template: string;
  comment: string;
  warnings: readonly FieldFault[];
  /** Absent where no pull request was given, so the item does not move. */
  transitions?: readonly Transition[];
}

/** The move a post makes; undefined where no pull request was given. */
type Move = ReviewMove | undefined;

async function postWorkSummary($: EngineInterface, input: PostInput): Promise<Outcome> {
  await closeTextReview($);
  const summary = await draftSummary($, input);
  if (summary.kind !== 'summary') return summary;
  const { key } = summary.item;
  const standing = standingOf({
    key,
    token: input.choice,
    text: summary.comment,
    offered: ['move', 'approve'],
  });
  if (standing.kind === 'not-offered') return notOffered(TOOL, key, input);
  const chosen = standing.kind === 'chosen' ? standing.chosen : undefined;
  const move = await settleMove(
    $,
    summary,
    chosen?.action === 'move' ? chosen.transitionId : undefined,
  );
  if (move?.kind === 'ask') return moveDecision(summary, move.candidates, input);
  const held = heldSummary(summary.item, move);
  const { reviewComment } = await loadReviewSettings($);
  if (!reviewComment || chosen?.action === 'approve') {
    return postedOutcome(summary, await postSummary($, held, summary.comment));
  }
  const redraft = redraftCall(TOOL, input);
  const isInPane = await showTextReview($, {
    subject: `work summary for ${key}`,
    question: `Post this work summary to ${key}${movedTo(held.move)}?`,
    tabName: 'Work Summary (Draft)',
    text: summary.comment,
    tool: TOOL,
    redraft,
    approve: { kind: 'post', summary: held },
  });
  const approval = choiceOn(key, summary.comment, { action: 'approve' });
  const post = callWith(TOOL, { ...input, choice: approval });
  const onChanges = whenChangesAsked(redraft);
  return {
    kind: 'done',
    summary: `The work summary for ${key} ${waitsOnApproval({ standing, isInPane })}.`,
    facts: { key, template: summary.template },
    shown: summary.comment,
    items: [],
    steps: [],
    caveats: lengthCaveats(summary),
    next: isInPane
      ? `End your turn: Approve in the Jira pane posts it and tells you how that went. Where the user approves otherwise, ${post}. ${onChanges}`
      : `Show the user this work summary as it is and ask them to approve it or say what to change, then end your turn. When they approve, ${post}. ${onChanges}`,
  };
}

async function draftSummary(
  $: EngineInterface,
  input: PostInput,
): Promise<Summary | Exclude<Outcome, { kind: 'done' }>> {
  const link = input.pull_request?.trim();
  if (link !== undefined && !/^https?:\/\/\S+$/.test(link)) {
    return refused(
      'invalid',
      `"pull_request" was "${link}", not a URL.`,
      "Call again with the pull request's URL, or without it where there is no pull request.",
    );
  }
  const call = callWith(TOOL, input);
  const resolved = await resolveWorkItem($, input.key, {
    onChosen: tellAgentToCall(TOOL, input),
    retry: call,
  });
  if (resolved.kind !== 'resolved') return resolved;
  const picked = await pickTemplate($, 'comment', {
    named: input.template,
    input: 'template',
    retry: call,
  });
  if (picked.kind !== 'picked') return picked;
  const values = input.fields ?? {};
  const checked = checkDraftValues(picked.resolved, values, callWithoutChoice(TOOL, input));
  if (checked.kind !== 'checked') return checked;
  const item = await readItem($, resolved.reference, call);
  if (item.kind !== 'item') return item;
  const listed =
    link === undefined ? undefined : await sessionJiraWriter($).listTransitions(item.item);
  if (listed?.kind === 'failed') {
    return connectorUnread({
      what: `The statuses ${item.item.key} can move to could not be read`,
      consequence: 'nothing was posted',
      reason: listed.message,
      retry: call,
    });
  }
  const { template } = picked.resolved;
  return {
    kind: 'summary',
    item: item.item,
    template: template.name,
    comment: renderDocument(template, values, {
      key: item.item.key,
      'item.summary': item.item.summary,
      'item.url': browseUrl(item.item),
      ...(link === undefined ? {} : { 'pullRequest.url': link }),
    }),
    warnings: checked.warnings,
    ...(listed === undefined ? {} : { transitions: listed.transitions }),
  };
}

/** The item as Jira holds it now. */
async function readItem(
  $: EngineInterface,
  reference: WorkItemReference,
  call: string,
): Promise<{ kind: 'item'; item: StoredWorkItem } | Refused | Unavailable> {
  const opened = await openWorkItem($, reference);
  if (opened.kind === 'gone') return notInJira(reference.key, keyCorrected(call));
  if (opened.kind === 'unavailable') {
    return connectorUnread({
      what: `${reference.key} could not be read from Jira`,
      consequence: 'nothing was posted',
      reason: opened.message,
      retry: call,
    });
  }
  return { kind: 'item', item: opened.item };
}

/** The move the post makes, remembering the status a `choice` settles for the item's workflow. */
async function settleMove(
  $: EngineInterface,
  { item, transitions }: Summary,
  transitionId: string | undefined,
): Promise<Move> {
  if (transitions === undefined) return undefined;
  const workflow = workflowOf(item);
  const move = planReviewMove(item.status, transitions, {
    ...(transitionId === undefined ? {} : { transitionId }),
    rememberedStatus: await rememberedStatus($, 'review', workflow),
  });
  if (move.kind === 'transition' && move.transition.id === transitionId) {
    await rememberStatus($, 'review', { workflow, status: move.transition.to.name });
  }
  return move;
}

/** `input` is the call the decision answers, named whole in its `Next:`. */
function moveDecision(
  { item, comment }: Summary,
  candidates: readonly Transition[],
  input: PostInput,
): Outcome {
  return {
    kind: 'decide',
    code: 'transition',
    askUser: true,
    question: `Which status means ${item.key} is in review?`,
    facts: { key: item.key, status: item.status.name },
    shown: null,
    options: candidates.map((transition) => ({
      label: transition.to.name,
      detail: `Move ${item.key} there once its work summary is posted.`,
      choice: choiceOn(item.key, comment, { action: 'move', transitionId: transition.id }),
    })),
    next: `Ask the user which, then ${callWithoutChoice(TOOL, input)} and that option's \`choice\`. Tell them their answer is kept for this project and work type.`,
  };
}

/** What Approve posts, and the move it makes after. */
function heldSummary(item: StoredWorkItem, move: Exclude<Move, { kind: 'ask' }>): HeldSummary {
  return {
    siteUrl: item.siteUrl,
    itemId: item.id,
    key: item.key,
    status: item.status.name,
    move: summaryMove(move),
  };
}

function summaryMove(move: Exclude<Move, { kind: 'ask' }>): SummaryMove {
  if (move === undefined) return { kind: 'stay', reason: 'no-pull-request' };
  if (move.kind === 'stay') return { kind: 'stay', reason: 'in-review' };
  if (move.kind === 'none') return { kind: 'stay', reason: 'no-review-status' };
  return { kind: 'transition', transitionId: move.transition.id, to: move.transition.to.name };
}

function movedTo(move: SummaryMove): string {
  return move.kind === 'transition' ? ` and move it to ${move.to}` : '';
}

function lengthCaveats({ warnings }: Summary): Done['caveats'] {
  return warnings.map((fault) => ({ code: 'field-length', message: faultText(fault) }));
}

function postedOutcome(summary: Summary, posted: Posted): Outcome {
  const { key } = summary.item;
  if (posted.kind === 'not-posted') return notPosted(key, posted.write);
  if (posted.moved.kind === 'move-failed') {
    return notMovedAfterComment(key, posted.commentUrl, posted.moved);
  }
  const moved = movedOutcome(key, posted.moved);
  return {
    kind: 'done',
    summary: `Posted the work summary to ${key}${moved.told}.`,
    facts: { key, comment: posted.commentUrl, status: posted.moved.status },
    items: [],
    steps: [{ name: 'comment', status: 'done' }, moved.step],
    caveats: [...lengthCaveats(summary), ...moved.caveats],
  };
}

/** How the move after a posted comment went, as the outcome tells it. */
interface MovedOutcome {
  /** What the summary line adds after the comment. */
  told: string;
  step: Step;
  caveats: Done['caveats'];
}

function movedOutcome(key: string, moved: Exclude<Moved, { kind: 'move-failed' }>): MovedOutcome {
  const skipped = (detail: string): Step => ({ name: 'transition', status: 'skipped', detail });
  if (moved.kind === 'moved') {
    return {
      told: ` and moved it to ${moved.to}`,
      step: { name: 'transition', status: 'done', detail: `to ${moved.to}` },
      caveats: [],
    };
  }
  if (moved.reason === 'no-pull-request') {
    return { told: '', step: skipped('no pull request was given'), caveats: [] };
  }
  if (moved.reason === 'in-review') {
    return { told: '', step: skipped(`already ${moved.status}`), caveats: [] };
  }
  return {
    told: '',
    step: skipped('no review status to move to'),
    caveats: [
      {
        code: 'no-review-transition',
        message: `${key} is still ${moved.status}: its workflow offers no move to a review status from there.`,
      },
    ],
  };
}

function notPosted(
  key: string,
  write: Extract<Posted, { kind: 'not-posted' }>['write'],
): Refused | Unavailable {
  return writeFailure(
    write,
    {
      refused: {
        what: `The work summary was not posted to ${key}`,
        next: 'Tell the user what Jira answered. Do not call again unchanged.',
      },
      failed: {
        what: `The work summary may or may not have been posted to ${key}`,
        next: `Do not call again: the comment may be posted already. Tell the user to check ${key} in Jira.`,
      },
    },
    [
      { name: 'comment', status: 'failed' },
      { name: 'transition', status: 'skipped' },
    ],
  );
}

/** The comment landed and the move did not: the error says both, and that a second call would post the comment twice. */
function notMovedAfterComment(
  key: string,
  comment: string,
  { to, write }: Extract<Moved, { kind: 'move-failed' }>,
): Refused | Unavailable {
  const answer = {
    what: `The work summary was posted to ${key} at ${comment}, but ${key} was not moved to ${to}`,
    next: 'Tell the user the comment is posted, with its link, and that the status is unchanged. Do not call again: the comment would be posted twice.',
  };
  return writeFailure(write, { refused: answer, failed: answer }, [
    { name: 'comment', status: 'done' },
    { name: 'transition', status: 'failed' },
  ]);
}

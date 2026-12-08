import { atom, read, update } from 'claude-code';
import type { EngineInterface } from 'claude-code';

import { runPaneAction, type ActionOutcome } from '../analytics/index';
import { firstLine } from '../message';
import {
  postSummary,
  raisePullRequest,
  workSummaryNext,
  type Posted,
  type Raised,
} from '../publish/index';
import type { DraftReview, HeldSummary, TextReview } from '../types';
import { openPaneFrom, pickTab } from './actions';
import { tellAgent } from './tell-agent';
import { dropRedraftingDraft } from './review-draft';
import { leaveReviewTab } from './review-tab';

const textReview = atom({ plugin: 'jira', key: 'textReview' } as const, null as TextReview | null);
const draftReview = atom(
  { plugin: 'jira', key: 'draftReview' } as const,
  null as DraftReview | null,
);

/** Shows the text on the review tab for the user to approve or send back; false where a work item's draft waits on the user there or no surface draws the pane, which then holds no text. */
export async function showTextReview(
  $: EngineInterface,
  review: Omit<TextReview, 'changes' | 'stage'>,
): Promise<boolean> {
  await dropRedraftingDraft($);
  if ((await read($, draftReview)) !== null) return false;
  await update($, textReview, () => ({ ...review, changes: '', stage: 'reviewing' as const }));
  await pickTab($, 'review');
  if (await openPaneFrom($, 'tool')) return true;
  await closeTextReview($);
  return false;
}

/** Takes the text off the review tab: a later call of its tool stands in its place. */
export async function closeTextReview($: EngineInterface): Promise<void> {
  await update($, textReview, () => null);
  await leaveReviewTab($);
}

/** Tells the agent the user approved the text shown, first posting it where it is a work summary or raising the pull request where it is one's description. */
export async function approveText($: EngineInterface): Promise<void> {
  const review = await read($, textReview);
  if (review === null || review.stage === 'publishing') return;
  await runPaneAction($, 'textApproved', () => approveShown($, review));
}

/** Failed where the post or the pull request the approval makes did not land. */
async function approveShown($: EngineInterface, review: TextReview): Promise<ActionOutcome> {
  const about = `the ${review.subject} in the Jira pane`;
  const { approve } = review;
  if (approve.kind === 'tell') {
    await closeTextReview($);
    await tellAgent($, `The user approved ${about}.`);
    return 'done';
  }
  await update($, textReview, (current) => current && { ...current, stage: 'publishing' as const });
  const { hasLanded, ending } = await publishApproved($, review, approve);
  await closeTextReview($);
  await tellAgent($, `The user approved ${about}${ending}`);
  return hasLanded ? 'done' : 'failed';
}

/** Posts the work summary or raises the pull request: whether it landed, and the rest of the sentence that says the user approved it. */
async function publishApproved(
  $: EngineInterface,
  review: TextReview,
  approve: Exclude<TextReview['approve'], { kind: 'tell' }>,
): Promise<{ hasLanded: boolean; ending: string }> {
  if (approve.kind === 'post') {
    const posted = await postSummary($, approve.summary, review.text);
    return {
      hasLanded: posted.kind === 'posted',
      ending: postedText(approve.summary, posted, review.tool),
    };
  }
  const raised = await raisePullRequest($, approve.pullRequest, review.text);
  return {
    hasLanded: raised.kind !== 'failed',
    ending: raisedText(raised, approve.pullRequest.key, review.tool),
  };
}

/** How raising the pull request went, as the rest of the sentence that says the user approved its description. */
function raisedText(raised: Raised, key: string, tool: string): string {
  if (raised.kind === 'failed') {
    return `, but the pull request was not raised: ${firstLine(raised.message)} Raise it another way with the description ${tool} answered, then call post_work_summary with its URL.`;
  }
  return `: ${raised.kind} the pull request, ${raised.url}. ${workSummaryNext(key, raised)}`;
}

/** How the post went, as the rest of the sentence that says the user approved it. */
function postedText({ key }: HeldSummary, posted: Posted, tool: string): string {
  if (posted.kind === 'not-posted') {
    const reason = firstLine(posted.write.message);
    if (posted.write.kind === 'refused') {
      return `, but Jira would not post it. It answered: ${reason} Tell the user what Jira answered.`;
    }
    return `, but it may or may not have been posted: the write failed with: ${reason} Do not call ${tool} again: it may be posted already. Tell the user to check ${key} in Jira.`;
  }
  const { commentUrl, moved } = posted;
  if (moved.kind === 'moved') return `: posted it, ${commentUrl}, and moved ${key} to ${moved.to}.`;
  if (moved.kind === 'move-failed') {
    return `: posted it, ${commentUrl}, but ${key} was not moved to ${moved.to}: ${firstLine(moved.write.message)} Tell the user the comment is posted, with its link, and that the status is unchanged. Do not call ${tool} again: it would be posted twice.`;
  }
  if (moved.reason === 'no-review-status') {
    return `: posted it, ${commentUrl}. ${key} is still ${moved.status}: its workflow offers no move to a review status from there. Tell the user.`;
  }
  return `: posted it, ${commentUrl}.`;
}

/** Sends the text back to the agent with what the user typed. */
export async function requestTextChanges($: EngineInterface): Promise<void> {
  const review = await read($, textReview);
  if (review === null || review.stage === 'publishing') return;
  await runPaneAction($, 'textChangesRequested', async () => {
    await closeTextReview($);
    const changes = review.changes.trim();
    const asked = changes === '' ? ', without saying which' : `: ${changes}`;
    await tellAgent(
      $,
      `The user asked for changes to the ${review.subject} in the Jira pane${asked}. Apply what they asked for, asking them where it is unclear, then ${review.redraft}.`,
    );
  });
}

export async function setTextChanges($: EngineInterface, changes: string): Promise<void> {
  await update($, textReview, (current) => current && { ...current, changes });
}

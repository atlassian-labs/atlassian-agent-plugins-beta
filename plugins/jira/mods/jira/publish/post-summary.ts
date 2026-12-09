import type { EngineInterface } from 'claude-code';

import { reportWrite } from '../analytics/index';
import { messageOf } from '../message';
import {
  publishWorkItemChange,
  sessionJiraWriter,
  type CommentWrite,
  type JiraWriter,
  type WorkItemReference,
  type Write,
  browseUrl,
} from '../store/index';
import type { HeldSummary, SummaryMove } from '../types';

/** How a work summary's post went: not posted, or posted with how the move after it went. */
export type Posted =
  | { kind: 'not-posted'; write: Exclude<CommentWrite, { kind: 'commented' }> }
  | { kind: 'posted'; commentUrl: string; moved: Moved };

export type Moved =
  | { kind: 'moved'; to: string; status: string }
  | { kind: 'move-failed'; to: string; write: Exclude<Write, { kind: 'written' }> }
  | {
      kind: 'stayed';
      status: string;
      reason: Extract<SummaryMove, { kind: 'stay' }>['reason'];
    };

/** Posts the comment to the item, then makes the move held with it. */
export async function postSummary(
  $: EngineInterface,
  summary: HeldSummary,
  comment: string,
): Promise<Posted> {
  const writer = sessionJiraWriter($);
  const commented = await commentOn(writer, summary, comment);
  if (commented.kind !== 'commented') return { kind: 'not-posted', write: commented };
  reportWrite($, 'commentPosted', { siteUrl: summary.siteUrl, id: summary.itemId });
  return {
    kind: 'posted',
    commentUrl: commentUrl(summary, commented.commentId),
    moved: await makeMove($, writer, summary),
  };
}

async function commentOn(
  writer: JiraWriter,
  { siteUrl, key }: HeldSummary,
  comment: string,
): Promise<CommentWrite> {
  try {
    return await writer.comment({ siteUrl, key }, comment);
  } catch (error) {
    return { kind: 'failed', message: messageOf(error) };
  }
}

function commentUrl(reference: HeldSummary, commentId: string | undefined): string {
  const url = browseUrl(reference);
  return commentId === undefined ? url : `${url}?focusedCommentId=${commentId}`;
}

/** Makes the move held. Where none lands, the comment is all that changed: its answer carries no item, so the item is published as changed with no search of Jira. */
async function makeMove(
  $: EngineInterface,
  writer: JiraWriter,
  { siteUrl, key, status, move }: HeldSummary,
): Promise<Moved> {
  if (move.kind === 'stay') {
    await publishWorkItemChange({ siteUrl, key });
    return { kind: 'stayed', status, reason: move.reason };
  }
  const written = await transitionTo(writer, { siteUrl, key }, move.transitionId);
  if (written.kind !== 'written') {
    await publishWorkItemChange({ siteUrl, key });
    return { kind: 'move-failed', to: move.to, write: written };
  }
  reportWrite($, 'workItemTransitioned', written.item);
  return { kind: 'moved', to: move.to, status: written.item.status.name };
}

async function transitionTo(
  writer: JiraWriter,
  reference: WorkItemReference,
  transitionId: string,
): Promise<Write> {
  try {
    return await writer.transition(reference, transitionId);
  } catch (error) {
    return { kind: 'failed', message: messageOf(error) };
  }
}

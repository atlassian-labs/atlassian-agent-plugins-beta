import type { EngineInterface } from 'claude-code';

import { reportWrite } from '../analytics/index';
import { sessionPullRequestWriter, type PullRequestDraft } from '../store/index';
import type { HeldPullRequest } from '../types';

/** How raising the pull request went: raised, the open one from the branch updated, or neither. */
export type Raised =
  { kind: 'raised' | 'updated'; url: string } | { kind: 'failed'; message: string };

/** Updates the open pull request from the branch where there is one, else raises one. */
export async function raisePullRequest(
  $: EngineInterface,
  pullRequest: HeldPullRequest,
  description: string,
): Promise<Raised> {
  const writer = sessionPullRequestWriter($);
  const draft = draftOf(pullRequest, description);
  const open = await writer.findOpen(draft.repository, draft.sourceBranch);
  if (open.kind === 'failed') {
    return {
      kind: 'failed',
      message: `The open pull requests from ${draft.sourceBranch} could not be read: ${open.message}`,
    };
  }
  const isOpen = open.kind === 'open';
  const write = isOpen ? await writer.update(open, draft) : await writer.create(draft);
  if (write.kind !== 'written') return write;
  reportWrite($, isOpen ? 'pullRequestUpdated' : 'pullRequestOpened', {
    siteUrl: pullRequest.siteUrl,
    id: pullRequest.itemId,
    pullRequest: write,
  });
  return { kind: isOpen ? 'updated' : 'raised', url: write.url };
}

/** What the agent does about the work summary once the pull request is raised or updated. */
export function workSummaryNext(
  key: string,
  { kind, url }: Exclude<Raised, { kind: 'failed' }>,
): string {
  if (kind === 'raised') return `Call post_work_summary for ${key} with pull_request ${url}.`;
  return `Post no work summary for this update unless the user asks for one; where they do, call post_work_summary for ${key} with pull_request ${url}.`;
}

function draftOf(pullRequest: HeldPullRequest, description: string): PullRequestDraft {
  const { workspace, repository, title, sourceBranch, targetBranch } = pullRequest;
  return { repository: { workspace, repository }, title, sourceBranch, targetBranch, description };
}

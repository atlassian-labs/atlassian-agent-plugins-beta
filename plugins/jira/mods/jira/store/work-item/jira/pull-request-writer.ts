/** The connector calls raising a work item's pull request on Bitbucket needs. */
export interface PullRequestWriter {
  /** The open pull request from the branch, where there is one. */
  findOpen(repository: BitbucketRepository, sourceBranch: string): Promise<OpenPullRequestRead>;
  create(draft: PullRequestDraft): Promise<PullRequestWrite>;
  update(pullRequest: OpenPullRequest, draft: PullRequestDraft): Promise<PullRequestWrite>;
}

export interface BitbucketRepository {
  workspace: string;
  repository: string;
}

export interface PullRequestDraft {
  repository: BitbucketRepository;
  title: string;
  sourceBranch: string;
  /** Null where Bitbucket raises it against the repository's main branch. */
  targetBranch: string | null;
  /** Markdown. */
  description: string;
}

export interface OpenPullRequest {
  id: number;
  url: string;
  /** Bitbucket's id of the repository the pull request is raised against, in braces; absent where its answer names none. */
  repositoryUuid?: string;
}

interface Failed {
  kind: 'failed';
  message: string;
}

export type OpenPullRequestRead = { kind: 'none' } | ({ kind: 'open' } & OpenPullRequest) | Failed;

export type PullRequestWrite = ({ kind: 'written' } & OpenPullRequest) | Failed;

import type { EngineInterface } from 'claude-code';

import { sessionWorkingCopy } from '../setup/index';
import { locateRemote } from './bitbucket-remote';

/** The branch a pull request would be raised from, and whether this tool can raise it. */
export type PullRequestSource =
  | { kind: 'bitbucket'; workspace: string; repository: string; branch: string }
  /** On Bitbucket, but origin lacks the branch or some of its commits. */
  | { kind: 'unpushed'; branch: string }
  /** `found` completes "The tool did not raise the pull request: …"; `host` is null where there is no remote. */
  | { kind: 'elsewhere'; found: string; host: string | null };

/** Reads the session repository's branch and origin remote, and whether origin holds every commit on the branch. */
export async function readPullRequestSource($: EngineInterface): Promise<PullRequestSource> {
  const copy = await sessionWorkingCopy($);
  if (copy?.vcs !== 'git' || copy.branch === null) {
    return elsewhere('no git branch is checked out in the session repository');
  }
  const { branch } = copy;
  const location = copy.remote === null ? null : locateRemote(copy.remote);
  if (location === null) return elsewhere('the repository has no origin remote');
  if (location.kind === 'elsewhere') {
    return {
      kind: 'elsewhere',
      found: `the repository's origin remote is on ${location.host}, not Bitbucket`,
      host: location.host,
    };
  }
  const unpushed = await $.process.run([
    'git',
    'rev-list',
    '--count',
    `refs/remotes/origin/${branch}..refs/heads/${branch}`,
  ]);
  if (unpushed.exitCode !== 0 || unpushed.stdout.trim() !== '0')
    return { kind: 'unpushed', branch };
  return { ...location, branch };
}

function elsewhere(found: string): PullRequestSource {
  return { kind: 'elsewhere', found, host: null };
}

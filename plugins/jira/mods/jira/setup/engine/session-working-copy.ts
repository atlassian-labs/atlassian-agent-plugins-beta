import type { EngineInterface, VcsWorkingCopy } from 'claude-code';

/** The working copy the session's directory is in, or null outside one. */
export async function sessionWorkingCopy($: EngineInterface): Promise<VcsWorkingCopy | null> {
  return $.vcs.detect({ path: await $.session.cwd() });
}

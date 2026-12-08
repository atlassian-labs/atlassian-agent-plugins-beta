import type { EngineInterface } from 'claude-code';

/** What a touch is filed under outside a repository. */
const NO_CODEBASE = 'none';

/** The repository the session runs in: its origin remote, or its root where it has none. */
export async function currentCodebase($: EngineInterface): Promise<string> {
  const repo = await $.session.repo();
  if (repo === null) return NO_CODEBASE;
  return repo.remote ?? repo.root;
}

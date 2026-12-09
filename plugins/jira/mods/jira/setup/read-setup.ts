import type { SetupPort } from './port';
import { readRepository, type Repository } from './repository';
import { computeStatus, type SetupStatus } from './status';

/** One read of the repository's setup: its files, and the state they make with what was decided. */
export interface Setup {
  readonly repository: Repository;
  readonly status: SetupStatus;
}

/** Reads the session repository's setup, writing nothing; `null` outside a git tree. */
export async function readSetup(port: SetupPort): Promise<Setup | null> {
  const repository = await readRepository(port);
  if (repository === null) return null;
  const stored = await port.readRecord(repository.root);
  return { repository, status: computeStatus(stored, repository) };
}

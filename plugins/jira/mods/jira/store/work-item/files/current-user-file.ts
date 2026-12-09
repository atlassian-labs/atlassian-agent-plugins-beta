import type { CurrentUser } from '../model/current-user.js';
import { isRecord } from '../is-record.js';
import { decodeEnvelope, encodeEnvelope } from './file-envelope.js';
import type { StoreFiles } from './store-files.js';

/** Undefined where the `current-user.json` at `path` is missing or unreadable. */
export async function readCurrentUser(
  files: StoreFiles,
  path: string,
): Promise<CurrentUser | undefined> {
  const text = await files.read(path);
  const value = text === undefined ? undefined : decodeEnvelope(text);
  if (!isRecord(value)) return undefined;
  const { accountId, fetchedAt } = value;
  if (typeof accountId !== 'string' || typeof fetchedAt !== 'string') return undefined;
  return { accountId, fetchedAt };
}

export function writeCurrentUser(
  files: StoreFiles,
  path: string,
  currentUser: CurrentUser,
): Promise<void> {
  return files.write(path, encodeEnvelope(currentUser));
}

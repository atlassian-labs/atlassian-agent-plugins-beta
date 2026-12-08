import { readCurrentUser, writeCurrentUser } from './files/current-user-file.js';
import { currentUserPath } from './files/paths.js';
import type { CurrentUser } from './model/current-user.js';
import type { StoreContext } from './store-context.js';

/** Reads the account from Jira only where none is stored. */
export async function currentUser(context: StoreContext): Promise<CurrentUser> {
  const path = currentUserPath(context.root);
  const stored = await readCurrentUser(context.files, path);
  if (stored !== undefined) return stored;
  const read: CurrentUser = {
    accountId: await context.reader.currentAccountId(),
    fetchedAt: context.clock().toISOString(),
  };
  await writeCurrentUser(context.files, path, read);
  return read;
}

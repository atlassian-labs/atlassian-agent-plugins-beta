import type { WorkItemReference } from './model/work-item-reference.js';
import type { StoreContext } from './store-context.js';
import { syncKeys } from './sync-keys.js';
import type { SyncResult } from './work-item-store.js';

/** The depth of the hierarchy: a sub-task's parent's parent. */
const MAX_ROUNDS = 3;

/** Stores the named keys the store lacks as summaries, then the parents their rows name, round by round. */
export async function storeNamedItems(
  context: StoreContext,
  siteUrl: string,
  keys: readonly string[],
): Promise<SyncResult> {
  const changed: WorkItemReference[] = [];
  const removed: WorkItemReference[] = [];
  let pending = keys;
  for (let round = 0; round < MAX_ROUNDS && pending.length > 0; round += 1) {
    const sync = await syncKeys(context, siteUrl, await unstoredKeys(context, siteUrl, pending));
    if (sync.kind === 'unavailable') return sync;
    changed.push(...sync.changed);
    removed.push(...sync.removed);
    pending = sync.rows.flatMap((row) => (row.parent ? [row.parent.key] : []));
  }
  return { kind: 'synced', changed, removed };
}

async function unstoredKeys(
  context: StoreContext,
  siteUrl: string,
  keys: readonly string[],
): Promise<string[]> {
  const unique = [...new Set(keys)];
  const stored = await Promise.all(unique.map((key) => context.workItems.exists({ siteUrl, key })));
  return unique.filter((_, index) => !stored[index]);
}

import type { StoreContext } from './store-context.js';
import { syncKeys } from './sync-keys.js';
import type { SyncResult } from './work-item-store.js';

export async function syncSummaries(
  context: StoreContext,
  siteUrl: string,
  keys: readonly string[],
): Promise<SyncResult> {
  const sync = await syncKeys(context, siteUrl, keys);
  if (sync.kind === 'unavailable') return sync;
  return { kind: 'synced', changed: sync.changed, removed: sync.removed };
}

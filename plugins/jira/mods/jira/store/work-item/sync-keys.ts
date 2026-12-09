import { storeProject } from './files/project-file.js';
import type { WorkItemFiles } from './files/work-item-files.js';
import type { WorkItemSummary } from './model/work-item.js';
import type { WorkItemReference } from './model/work-item-reference.js';
import type { StoreContext } from './store-context.js';
import { storeReadings } from './store-readings.js';

export type KeySync =
  | {
      kind: 'synced';
      rows: readonly WorkItemSummary[];
      changed: readonly WorkItemReference[];
      removed: readonly WorkItemReference[];
    }
  | { kind: 'unavailable'; message: string };

/** Searches these keys as summaries, stores the rows, and deletes the stored keys it did not return. */
export async function syncKeys(
  context: StoreContext,
  siteUrl: string,
  keys: readonly string[],
): Promise<KeySync> {
  if (keys.length === 0) return { kind: 'synced', rows: [], changed: [], removed: [] };
  const search = await context.reader.searchSummaries(siteUrl, keyInJql(keys));
  if (search.kind === 'failed') return { kind: 'unavailable', message: search.message };
  const changed = await storeReadings(context.workItems, search.items);
  for (const project of search.projects) await storeProject(context.files, context.root, project);
  const removed = await removeStored(context.workItems, unreturnedOf(siteUrl, keys, search.items));
  return { kind: 'synced', rows: search.items, changed, removed };
}

function keyInJql(keys: readonly string[]): string {
  return `key in (${keys.map((key) => JSON.stringify(key)).join(', ')})`;
}

// A moved item's row arrives under its new key, so its old key is unreturned too.
function unreturnedOf(
  siteUrl: string,
  keys: readonly string[],
  rows: readonly WorkItemSummary[],
): WorkItemReference[] {
  const returned = new Set(rows.map((row) => row.key));
  return [...new Set(keys)].filter((key) => !returned.has(key)).map((key) => ({ siteUrl, key }));
}

async function removeStored(
  workItems: WorkItemFiles,
  references: readonly WorkItemReference[],
): Promise<WorkItemReference[]> {
  const stored = await Promise.all(
    references.map(async (reference) => ((await workItems.exists(reference)) ? [reference] : [])),
  );
  const removed = stored.flat();
  await workItems.remove(removed);
  return removed;
}

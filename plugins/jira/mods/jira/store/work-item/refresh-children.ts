import { storeProject } from './files/project-file.js';
import { listChildren } from './list-children.js';
import type { WorkItemReference } from './model/work-item-reference.js';
import type { StoreContext } from './store-context.js';
import { storeReadings } from './store-readings.js';
import type { SyncResult } from './work-item-store.js';

/** Stores each page of the parent and its children as it arrives, calling `onPageStored` where the page changed a file, then deletes the stored children Jira did not return. */
export async function refreshChildren(
  context: StoreContext,
  parent: WorkItemReference,
  onPageStored: () => Promise<void>,
): Promise<SyncResult> {
  const { reader, workItems, files, root } = context;
  const storedChildren = Object.keys(await listChildren(context, parent));
  const changed: WorkItemReference[] = [];
  const search = await reader.searchSummaries(
    parent.siteUrl,
    parentAndChildrenJql(parent.key, storedChildren),
    async (page) => {
      const stored = await storeReadings(workItems, page.items);
      for (const project of page.projects) await storeProject(files, root, project);
      changed.push(...stored);
      if (stored.length > 0) await onPageStored();
    },
  );
  if (search.kind === 'failed') return { kind: 'unavailable', message: search.message };
  const returned = new Set(search.items.map((row) => row.key));
  const removed = storedChildren
    .filter((key) => !returned.has(key))
    .map((key) => ({ siteUrl: parent.siteUrl, key }));
  await workItems.remove(removed);
  return { kind: 'synced', changed, removed };
}

// Jira fails a search none of whose keys names an item, so the stored children share the parent's key clause.
function parentAndChildrenJql(key: string, storedChildren: readonly string[]): string {
  const keys = [key, ...storedChildren].map((named) => JSON.stringify(named)).join(', ');
  return `key in (${keys}) OR parent = ${JSON.stringify(key)}`;
}

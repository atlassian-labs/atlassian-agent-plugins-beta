import { storeProject } from './files/project-file.js';
import type { Project } from './model/project.js';
import type { StoreContext } from './store-context.js';
import { storeReadings } from './store-readings.js';
import { syncKeys } from './sync-keys.js';
import type { ParentChange, SyncResult, WrittenWorkItem } from './work-item-store.js';

export interface RecordedWrite {
  readonly written: WrittenWorkItem;
  readonly project: Project;
  readonly parentChange: ParentChange;
}

export async function recordWrite(
  context: StoreContext,
  { written, project, parentChange }: RecordedWrite,
): Promise<SyncResult> {
  const keepsParent = parentChange.kind === 'unchanged';
  const reference = { siteUrl: written.siteUrl, key: written.key };
  const stored = keepsParent ? await context.workItems.read(reference) : undefined;
  if (keepsParent && stored === undefined) {
    return recordFromSearch(context, written);
  }
  const parent = parentChange.kind === 'set' ? parentChange.parent : stored?.parent;
  const changed = await storeReadings(context.workItems, [
    { ...written, detail: 'summary', parent },
  ]);
  await storeProject(context.files, context.root, project);
  return { kind: 'synced', changed, removed: [] };
}

async function recordFromSearch(
  context: StoreContext,
  written: WrittenWorkItem,
): Promise<SyncResult> {
  const sync = await syncKeys(context, written.siteUrl, [written.key]);
  if (sync.kind === 'unavailable') return sync;
  if (!sync.rows.some((row) => row.key === written.key)) {
    return {
      kind: 'unavailable',
      message: `Jira's search did not return ${written.key} yet, so its parent is unknown and it was not stored. Read it again shortly.`,
    };
  }
  return { kind: 'synced', changed: sync.changed, removed: sync.removed };
}

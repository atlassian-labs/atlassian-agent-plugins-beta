import { readProjectIndex, writeProjectIndex } from './files/project-index-file.js';
import { projectIndexPath, workItemKeyOfFile, workItemsDirectory } from './files/paths.js';
import type { FileEntry } from './files/store-files.js';
import type { ProjectIndex, WorkItemIndexEntry } from './model/project-index.js';
import type { StoredWorkItem } from './model/work-item.js';
import type { StoreContext } from './store-context.js';

/** Reuses an entry whose file is unchanged, rebuilds one whose file changed, and drops one whose file is gone. */
export async function listProject(
  context: StoreContext,
  siteUrl: string,
  projectKey: string,
): Promise<ProjectIndex> {
  const { files, root } = context;
  const indexPath = projectIndexPath(root, siteUrl, projectKey);
  const [listed, stored] = await Promise.all([
    files.list(workItemsDirectory(root, siteUrl, projectKey)),
    readProjectIndex(files, indexPath),
  ]);
  const project = { siteUrl, projectKey, stored };
  const settled = await Promise.all(listed.map((file) => settleEntry(context, project, file)));
  const entries = Object.fromEntries(settled.flatMap((pair) => (pair ? [pair] : [])));
  const index = { entries };
  if (hasChanged(stored, index)) await writeProjectIndex(files, indexPath, index);
  return index;
}

type IndexPair = [key: string, entry: WorkItemIndexEntry];

interface StoredProject {
  readonly siteUrl: string;
  readonly projectKey: string;
  readonly stored: ProjectIndex;
}

/** Undefined where the file is not a readable work item. */
async function settleEntry(
  context: StoreContext,
  { siteUrl, projectKey, stored }: StoredProject,
  file: FileEntry,
): Promise<IndexPair | undefined> {
  const key = workItemKeyOfFile(projectKey, file.name);
  if (key === undefined) return undefined;
  const held = stored.entries[key];
  if (held?.fileModifiedAt === file.modifiedAt && held.fileSize === file.size) {
    return [key, held];
  }
  const record = await context.workItems.read({ siteUrl, key });
  if (record === undefined) return undefined;
  return [key, indexEntryOf(record, file)];
}

// A reused entry is the stored object itself, so identity tells reused from rebuilt.
function hasChanged(stored: ProjectIndex, index: ProjectIndex): boolean {
  const keys = Object.keys(index.entries);
  if (keys.length !== Object.keys(stored.entries).length) return true;
  return keys.some((key) => stored.entries[key] !== index.entries[key]);
}

function indexEntryOf(record: StoredWorkItem, file: FileEntry): WorkItemIndexEntry {
  const header = {
    summary: record.summary,
    type: record.type,
    status: record.status,
    priority: record.priority,
    parent: record.parent,
    links: record.links,
    updatedAt: record.updatedAt,
    fileModifiedAt: file.modifiedAt,
    fileSize: file.size,
    assignee: record.assignee,
  };
  if (record.detail === 'summary') return { ...header, detail: 'summary' };
  return { ...header, detail: 'full', detailSyncedAt: record.detailSyncedAt };
}

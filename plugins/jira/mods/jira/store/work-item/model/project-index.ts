import type { WorkItem, WorkItemHeader } from './work-item.js';

/** Derived from the project's work item files; deletable at any time. */
export interface ProjectIndex {
  /** By work item key. */
  entries: { [key: string]: WorkItemIndexEntry };
}

export type WorkItemIndexEntry = IndexedHeader &
  ({ detail: 'summary' } | { detail: 'full'; detailSyncedAt: WorkItem['detailSyncedAt'] });

type IndexedHeader = Pick<
  WorkItemHeader,
  'summary' | 'type' | 'status' | 'priority' | 'parent' | 'assignee' | 'links' | 'updatedAt'
> & {
  /** The work item file's modification time when this entry was built. */
  fileModifiedAt: number;
  /** The work item file's size when this entry was built. */
  fileSize: number;
};

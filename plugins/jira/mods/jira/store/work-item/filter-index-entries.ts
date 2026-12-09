import type { ProjectIndex, WorkItemIndexEntry } from './model/project-index.js';
import type { Status } from './model/status.js';
import { isSameReference } from './is-same-reference.js';
import type { WorkItemReference } from './model/work-item-reference.js';
import { isEarlier } from './updated-at.js';

/** An entry passes where it meets every criterion given. */
export interface IndexEntryFilter {
  statusCategories?: readonly Status['category'][];
  hierarchyLevels?: readonly number[];
  parent?: WorkItemReference;
  assigneeAccountId?: string;
  /** Keeps entries updated at or after this instant. */
  updatedSince?: string;
}

export function filterIndexEntries(
  entries: ProjectIndex['entries'],
  filter: IndexEntryFilter,
): ProjectIndex['entries'] {
  return Object.fromEntries(Object.entries(entries).filter(([, entry]) => passes(entry, filter)));
}

function passes(entry: WorkItemIndexEntry, filter: IndexEntryFilter): boolean {
  const { statusCategories, hierarchyLevels, parent, assigneeAccountId, updatedSince } = filter;
  if (statusCategories && !statusCategories.includes(entry.status.category)) return false;
  if (hierarchyLevels && !hierarchyLevels.includes(entry.type.hierarchyLevel)) return false;
  if (parent && !isSameReference(entry.parent, parent)) return false;
  if (assigneeAccountId !== undefined && entry.assignee?.accountId !== assigneeAccountId) {
    return false;
  }
  if (updatedSince !== undefined && isEarlier(entry.updatedAt, updatedSince)) return false;
  return true;
}

import type { Attachment } from './attachment.js';
import type { Named } from './named.js';
import type { RichText } from './rich-text.js';
import type { Status } from './status.js';
import type { User } from './user.js';
import type { WorkItemLink } from './work-item-link.js';
import type { WorkItemReference } from './work-item-reference.js';
import type { WorkItemType } from './work-item-type.js';

export type StoredWorkItem = WorkItem | WorkItemSummary;

export interface WorkItemSummary extends WorkItemHeader {
  detail: 'summary';
}

export interface WorkItem extends WorkItemHeader {
  detail: 'full';
  /** The `updatedAt` the item had when the properties below were read. */
  detailVersion: string;
  /** When the item was last read in full from Jira, by the user's clock. */
  detailSyncedAt: string;

  description?: RichText;
  statusCategoryChangedAt?: string;
  resolution?: Named;
  resolvedAt?: string;
  reporter?: User;
  creator?: User;
  subtasks: readonly WorkItemReference[];
  labels: readonly string[];
  components: readonly Named[];
  fixVersions: readonly Named[];
  affectsVersions: readonly Named[];
  /** Date only, YYYY-MM-DD. */
  dueDate?: string;
  createdAt: string;
  attachments: readonly Attachment[];
  /** Their text is not stored. */
  commentTotal: number;
}

/** The summary properties, which every stored work item has. */
export interface WorkItemHeader extends WorkItemReference {
  /** Jira's own id, which survives a move between projects. */
  id: string;
  summary: string;
  type: WorkItemType;
  status: Status;
  priority?: Named;
  parent?: WorkItemReference;
  /** Absent where the item is unassigned. */
  assignee?: User;
  /** Absent where only a write's answer, which carries no links, has been stored. */
  links?: readonly WorkItemLink[];
  /** Jira's `updated`, and the record's version. */
  updatedAt: string;
}

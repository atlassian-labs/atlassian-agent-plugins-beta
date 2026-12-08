import type { Status } from './status.js';
import type { WorkItemReference } from './work-item-reference.js';

export interface WorkItemLink {
  id: string;
  /** The link type's name, such as "Depends". */
  type: string;
  /** The phrase for this item's side, such as "depends on". */
  relation: string;
  direction: 'inward' | 'outward';
  item: WorkItemReference;
  /** The linked item's status, which Jira gives without its id. */
  status: Omit<Status, 'id'>;
}

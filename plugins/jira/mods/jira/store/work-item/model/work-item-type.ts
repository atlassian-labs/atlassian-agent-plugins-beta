import type { Named } from './named.js';

export interface WorkItemType extends Named {
  /** -1 sub-task, 0 story, task or bug, 1 epic, 2 or more above an epic. */
  hierarchyLevel: number;
}

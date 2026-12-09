import type { WorkItemLink } from './model/work-item-link.js';

const BLOCKED_BY_RELATION = 'is blocked by';

/** Whether the linked item blocks this one: an inward link worded "is blocked by", whatever its type is named. */
export function isBlocker(link: Pick<WorkItemLink, 'direction' | 'relation'>): boolean {
  return link.direction === 'inward' && link.relation.toLowerCase() === BLOCKED_BY_RELATION;
}

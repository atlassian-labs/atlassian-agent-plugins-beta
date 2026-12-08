import type { WorkItemReference } from './model/work-item-reference.js';

export function isSameReference(
  reference: WorkItemReference | null | undefined,
  other: WorkItemReference,
): boolean {
  return reference?.siteUrl === other.siteUrl && reference.key === other.key;
}

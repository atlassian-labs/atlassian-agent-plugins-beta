import { type WorkItemReference } from '../store/index';

/** One text per work item, for a Map or a Set to key on. */
export function referenceId(reference: WorkItemReference): string {
  return `${reference.siteUrl} ${reference.key}`;
}

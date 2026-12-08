import type { StoredWorkItem } from './model/work-item.js';
import type { WorkItemReference } from './model/work-item-reference.js';
import type { StoreContext } from './store-context.js';

export function find(
  context: StoreContext,
  reference: WorkItemReference,
): Promise<StoredWorkItem | undefined> {
  return context.workItems.read(reference);
}

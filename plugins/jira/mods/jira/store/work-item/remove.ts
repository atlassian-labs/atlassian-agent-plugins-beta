import type { WorkItemReference } from './model/work-item-reference.js';
import type { StoreContext } from './store-context.js';

export function remove(context: StoreContext, reference: WorkItemReference): Promise<void> {
  return context.workItems.remove([reference]);
}

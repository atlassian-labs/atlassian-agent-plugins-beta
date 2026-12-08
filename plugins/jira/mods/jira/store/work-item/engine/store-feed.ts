import type { WorkItemReference } from '../model/work-item-reference.js';

/** What a read or a write of Jira fed the work item store. */
export interface StoreFeed {
  /** The item the call was made for: one it read or wrote, not the rows of a search or the ends of a link. */
  touched: readonly WorkItemReference[];
  /** The stored items the call changed or removed. */
  changed: readonly WorkItemReference[];
}

type StoreFeedListener = (feed: StoreFeed) => Promise<void>;

let listener: StoreFeedListener | undefined;

/** Has `next` told of every feed from here on, in place of the listener before it. */
export function onStoreFeed(next: StoreFeedListener): void {
  listener = next;
}

/** Tells the listener of a change whose answer carries no item to store, such as a new comment. */
export function publishWorkItemChange(reference: WorkItemReference): Promise<void> {
  return publishStoreFeed({ touched: [], changed: [reference] });
}

/** Resolves once the listener has taken the feed in, so what follows a write sees what it showed. */
export async function publishStoreFeed(feed: StoreFeed): Promise<void> {
  await listener?.(feed);
}

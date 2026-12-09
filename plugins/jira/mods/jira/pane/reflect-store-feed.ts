import type { EngineInterface } from 'claude-code';

import { messageOf } from '../message';
import { reportStoreFailure, type StoreFeed } from '../store/index';
import { refreshListsIfListed } from './actions';
import { rereadShownItem } from './show-item';
import { recordTouches } from '../recent-work/index';

/** Shows in the pane what a read or a write of Jira fed the store: a touch of its item, the item on show read again, the lists read again. Never throws. */
export async function reflectStoreFeed($: EngineInterface, feed: StoreFeed): Promise<void> {
  try {
    await recordTouches($, feed.touched);
    await rereadShownItem($, feed.changed);
    if (feed.touched.length + feed.changed.length > 0) await refreshListsIfListed($);
  } catch (error) {
    reportStoreFailure($, messageOf(error));
  }
}

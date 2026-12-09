import type { EngineInterface } from 'claude-code';

import { messageOf } from '../../../message';
import { reportStoreFailure } from './report-store-failure';
import { sessionWorkItemStore } from './session-work-item-store';

export async function sweepExpiredWorkItems($: EngineInterface): Promise<void> {
  try {
    await (await sessionWorkItemStore($)).removeExpired();
  } catch (error) {
    reportStoreFailure($, messageOf(error));
  }
}

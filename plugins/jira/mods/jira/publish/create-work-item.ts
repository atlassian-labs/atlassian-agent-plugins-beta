import type { EngineInterface } from 'claude-code';

import { reportWrite } from '../analytics/index';
import { messageOf } from '../message';
import { sessionJiraWriter, type Write } from '../store/index';
import type { HeldDraft } from '../types';

/** Creates the work item the user approved. */
export async function createWorkItem($: EngineInterface, draft: HeldDraft): Promise<Write> {
  try {
    const created = await sessionJiraWriter($).create(draft);
    if (created.kind !== 'written') return created;
    reportWrite($, 'workItemCreated', created.item);
    return created;
  } catch (error) {
    return { kind: 'failed', message: messageOf(error) };
  }
}

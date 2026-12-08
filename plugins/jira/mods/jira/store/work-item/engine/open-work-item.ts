import type { EngineInterface } from 'claude-code';

import { messageOf } from '../../../message';
import type { WorkItemReference } from '../model/work-item-reference.js';
import type { OpenResult } from '../work-item-store.js';
import { sessionWorkItemStore } from './session-work-item-store';

/** The session store's `open`. Never throws: a store that cannot be built or read answers unavailable. */
export async function openWorkItem(
  $: EngineInterface,
  reference: WorkItemReference,
): Promise<OpenResult> {
  try {
    return await (await sessionWorkItemStore($)).open(reference);
  } catch (error) {
    return { kind: 'unavailable', message: messageOf(error) };
  }
}

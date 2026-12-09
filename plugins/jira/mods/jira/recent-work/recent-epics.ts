import type { EngineInterface } from 'claude-code';

import { sessionWorkItemStore } from '../store/index';
import { readArchived } from './archived';
import { readEpicRows } from './listing';
import { readTouches, touchesInScope } from './touches';
import type { EpicRow } from '../types';

const EVERY_REPOSITORY = null;

/** The Epics tab's rows from every repository, newest first, less those the user archived. Never calls Jira. */
export async function readRecentEpics($: EngineInterface): Promise<EpicRow[]> {
  const rows = await readEpicRows(await sessionWorkItemStore($), {
    touches: touchesInScope(await readTouches($), EVERY_REPOSITORY),
    archived: await readArchived($),
    accountId: undefined,
  });
  return rows.filter((row) => !row.isArchived);
}

import type { EngineInterface } from 'claude-code';

import { sessionWorkItemStore } from '../store/index';
import { readArchived } from './archived';
import { readRecentRows } from './listing';
import { readTouches, touchesInScope } from './touches';
import type { RecentRow } from '../types';

const EVERY_REPOSITORY = null;

/** The Recent work tab's rows from every repository, newest first, less those the user archived, with no sub-tasks. Never calls Jira. */
export async function readRecentWork($: EngineInterface): Promise<RecentRow[]> {
  const rows = await readRecentRows(
    await sessionWorkItemStore($),
    {
      touches: touchesInScope(await readTouches($), EVERY_REPOSITORY),
      archived: await readArchived($),
      accountId: undefined,
    },
    { subtasks: 'skip' },
  );
  return rows.filter((row) => !row.isArchived);
}

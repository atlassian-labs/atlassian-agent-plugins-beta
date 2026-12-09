import type { EngineInterface } from 'claude-code';

import { doneCount, readRecentEpics } from '../recent-work/index';
import type { EpicRow } from '../types';
import { answerTool, defineTool } from './define-tool';
import { DEFAULT_LIMIT, listLimit } from './list-limit';
import type { ListedItem, Outcome } from './outcome';

export const LIST_RECENT_EPICS = defineTool({
  name: 'list_recent_epics',
  description:
    "Lists the epics recently shown, read by key or changed, and those holding a work item recently shown or claimed, from any repository, newest first, each with its status and how many of its children are done, leaving out those the user archived on the Jira pane's Epics tab. A count covers only the children known so far. Call it when the user asks for their recent epics. The user archives or restores an epic on that tab, not through this tool. To find epics by anything else, or to read an epic's children or its full progress, search with the Atlassian connector's own tools instead.",
  inputs: {},
  optionalInputs: {
    limit: `How many epics to list, as a whole number of 1 or more; ${DEFAULT_LIMIT} where left out.`,
  },
});

export function answerListRecentEpics(
  $: EngineInterface,
  given: Readonly<Record<string, unknown>>,
): Promise<{ result: string } | { deny: string }> {
  return answerTool($, LIST_RECENT_EPICS, { given, run: ({ limit }) => listRecentEpics($, limit) });
}

async function listRecentEpics($: EngineInterface, limit: string | undefined): Promise<Outcome> {
  const count = listLimit(limit);
  if (typeof count !== 'number') return count;
  const items = (await readRecentEpics($)).slice(0, count).map(listedEpic);
  if (items.length === 0) {
    return {
      kind: 'done',
      summary: 'No recent epics to list.',
      facts: {},
      items: [],
      steps: [],
      caveats: [],
      next: "Tell the user an epic is listed once it is shown, claimed, or read by key or changed through the Atlassian connector, or once a work item under it is shown or claimed, and that epics they archived on the Jira pane's Epics tab are left out.",
    };
  }
  return {
    kind: 'done',
    summary: `Listing ${items.length} recent epic(s), newest first.`,
    facts: {},
    items,
    steps: [],
    caveats: [],
  };
}

function listedEpic({ key, summary, status, children }: EpicRow): ListedItem {
  const progress =
    children.length === 0 ? 'none known' : `${doneCount(children)} of ${children.length} done`;
  return { key, summary, facts: { status: status.name, children: progress } };
}

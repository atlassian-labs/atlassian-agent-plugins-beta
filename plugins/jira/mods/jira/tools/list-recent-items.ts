import type { EngineInterface } from 'claude-code';

import { readRecentWork, RECENT_LIMIT } from '../recent-work/index';
import type { RecentRow } from '../types';
import { answerTool, defineTool } from './define-tool';
import { DEFAULT_LIMIT, listLimit } from './list-limit';
import type { ListedItem, Outcome } from './outcome';

export const LIST_RECENT_ITEMS = defineTool({
  name: 'list_recent_items',
  description:
    "Lists the Jira work items recently shown, read by key or changed from any repository, newest first, leaving out those the user archived on the Jira pane's Recent work tab. Call it when the user asks for their recent work or recent work items. The user archives or restores an item on that tab, not through this tool. To find items by anything else, search with the Atlassian connector's own tools instead.",
  inputs: {},
  optionalInputs: {
    limit: `How many items to list, as a whole number of 1 or more; ${DEFAULT_LIMIT} where left out. The list holds at most ${RECENT_LIMIT}.`,
  },
});

export function answerListRecentItems(
  $: EngineInterface,
  given: Readonly<Record<string, unknown>>,
): Promise<{ result: string } | { deny: string }> {
  return answerTool($, LIST_RECENT_ITEMS, { given, run: ({ limit }) => listRecentItems($, limit) });
}

async function listRecentItems($: EngineInterface, limit: string | undefined): Promise<Outcome> {
  const count = listLimit(limit);
  if (typeof count !== 'number') return count;
  const items = (await readRecentWork($)).slice(0, count).map(listedItem);
  if (items.length === 0) {
    return {
      kind: 'done',
      summary: 'No recent work items to list.',
      facts: {},
      items: [],
      steps: [],
      caveats: [],
      next: "Tell the user a work item is listed once it is shown, claimed, or read by key or changed through the Atlassian connector, and that items they archived on the Jira pane's Recent work tab are left out.",
    };
  }
  return {
    kind: 'done',
    summary: `Listing ${items.length} recent work item(s), newest first.`,
    facts: {},
    items,
    steps: [],
    caveats: [],
  };
}

function listedItem({ key, summary, status, assignee }: RecentRow): ListedItem {
  const assigneeName = assignee.is === 'none' ? 'unassigned' : assignee.name;
  return { key, summary, facts: { status: status.name, assignee: assigneeName } };
}

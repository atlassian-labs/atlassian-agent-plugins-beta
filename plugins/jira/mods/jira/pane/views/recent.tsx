import { atom, read, update } from 'claude-code';
import type { EngineInterface, RenderElement } from 'claude-code';

import { runPaneAction } from '../../analytics/index';
import type { ViewContext } from '../chrome';
import { shownRows } from '../format';
import { DEFAULT_SORT } from '../sort';
import type { Filter, RecentGroup, SortBy } from '../../types';
import { listLines, readListState } from './list-state';
import { nativeRecent } from './recent-native';
import { terminalRecent } from './recent-terminal';

const recent = atom({ plugin: 'jira', key: 'recent' } as const, [] as RecentGroup[]);
const collapsedProjects = atom(
  { plugin: 'jira', key: 'collapsedProjects' } as const,
  [] as string[],
);
const openRecent = atom({ plugin: 'jira', key: 'openRecent' } as const, null as string | null);
const recentSort = atom({ plugin: 'jira', key: 'recentSort' } as const, DEFAULT_SORT as SortBy);
// Same atom as register.tsx's: where the pane's focus ring last landed, by element key.
const ring = atom({ plugin: 'jira', key: 'ring' } as const, null as string | null);

const EMPTY_TEXT: Record<Filter, string> = {
  all: 'No recent work recorded yet. Read an item with "show me KEY-1".',
  codebase: 'No recent work recorded for this repo yet. Read an item with "show me KEY-1".',
};

export async function drawRecent($: EngineInterface, ctx: ViewContext): Promise<RenderElement> {
  const state = await readListState($);
  // A project whose every item is archived or done and hidden is not listed.
  const groups = (await read($, recent))
    .map((group) => ({
      ...group,
      items: shownRows(group.items, {
        showArchived: state.isArchivedShown,
        hideDone: state.isDoneHidden,
      }),
    }))
    .filter((group) => group.items.length > 0);
  const shown = {
    state,
    groups,
    sortBy: await read($, recentSort),
    open: await read($, openRecent),
    lines: listLines(ctx, state, groups.length === 0 ? EMPTY_TEXT : null),
    onToggleItem: (key: string) =>
      void runPaneAction($, 'rowToggled', async () => {
        await update($, openRecent, (open) => (open === key ? null : key));
      }),
  };
  if (!ctx.isTerminal) return nativeRecent($, ctx, shown);
  return terminalRecent($, ctx, {
    ...shown,
    collapsed: await read($, collapsedProjects),
    ringKey: await read($, ring),
  });
}

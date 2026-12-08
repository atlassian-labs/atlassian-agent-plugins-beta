import { atom, read, update } from 'claude-code';
import type { EngineInterface, RenderElement } from 'claude-code';

import { runPaneAction } from '../../analytics/index';
import { detailEpic, refreshWorkItem } from '../actions';
import type { ViewContext } from '../chrome';
import { shownRows } from '../format';
import { DEFAULT_SORT, sortRows } from '../sort';
import type { ChildOrder, EpicRow, Filter, SortBy } from '../../types';
import { nativeEpics } from './list-native';
import { listLines, readListState } from './list-state';
import { terminalEpics } from './list-terminal';

const epics = atom({ plugin: 'jira', key: 'epics' } as const, [] as EpicRow[]);
const expanded = atom({ plugin: 'jira', key: 'expanded' } as const, null as string | null);
const childOrder = atom({ plugin: 'jira', key: 'childOrder' } as const, 'listed' as ChildOrder);
const epicSort = atom({ plugin: 'jira', key: 'epicSort' } as const, DEFAULT_SORT as SortBy);
const openChild = atom({ plugin: 'jira', key: 'openChild' } as const, null as string | null);
const expandedStories = atom({ plugin: 'jira', key: 'expandedStories' } as const, [] as string[]);
const epicsReadOnExpand = atom(
  { plugin: 'jira', key: 'epicsReadOnExpand' } as const,
  [] as string[],
);
// Same atom as register.tsx's: where the pane's focus ring last landed, by element key.
const ring = atom({ plugin: 'jira', key: 'ring' } as const, null as string | null);

const EMPTY_TEXT: Record<Filter, string> = {
  all: 'No epics recorded yet. Read one with "show me KEY-1 and its children".',
  codebase: 'No epics recorded for this repo yet. Read one with "show me KEY-1 and its children".',
};

export async function drawList($: EngineInterface, ctx: ViewContext): Promise<RenderElement> {
  const state = await readListState($);
  const sortBy = await read($, epicSort);
  const list = sortRows(
    shownRows(await read($, epics), {
      showArchived: state.isArchivedShown,
      hideDone: state.isDoneHidden,
    }),
    sortBy,
  );
  const shown = {
    state,
    list,
    sortBy,
    open: await read($, expanded),
    openStories: await read($, expandedStories),
    lines: listLines(ctx, state, list.length === 0 ? EMPTY_TEXT : null),
    onPressEpic: (key: string) => void pressEpic($, key),
    onToggleStory: (key: string) =>
      void runPaneAction($, 'rowToggled', async () => {
        await update($, expandedStories, (keys) =>
          keys.includes(key) ? keys.filter((open) => open !== key) : [...keys, key],
        );
      }),
  };
  if (!ctx.isTerminal) return nativeEpics($, ctx, { ...shown, order: await read($, childOrder) });
  return terminalEpics($, ctx, {
    ...shown,
    openedChild: await read($, openChild),
    ringKey: await read($, ring),
  });
}

/** Opens the epic's rows, reading the links and sub-tasks of its children, or shuts them. */
async function pressEpic($: EngineInterface, key: string): Promise<void> {
  const wasOpen = (await read($, expanded)) === key;
  await runPaneAction($, 'rowToggled', async () => {
    await update($, expanded, () => (wasOpen ? null : key));
    if (!wasOpen) await detailEpic($, key);
  });
  if (!wasOpen) await readUnstoredChildren($, key);
}

/** Reads the epic's children from Jira where none is stored, once a session: an epic with none is not read on every press. */
async function readUnstoredChildren($: EngineInterface, key: string): Promise<void> {
  const epic = (await read($, epics)).find((row) => row.key === key);
  if (epic === undefined || epic.children.length > 0) return;
  let isFirstRead = false;
  await update($, epicsReadOnExpand, (keys) => {
    isFirstRead = !keys.includes(key);
    return isFirstRead ? [...keys, key] : keys;
  });
  if (isFirstRead) await refreshWorkItem($, epic);
}

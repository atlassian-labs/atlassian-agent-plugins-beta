import { atom, update } from 'claude-code';
import type { EngineInterface, RenderElement } from 'claude-code';

import { runPaneAction } from '../../analytics/index';
import {
  archiveItem,
  cycleSort,
  openGraph,
  pressRelist,
  toggleFilter,
  refreshWorkItem,
  toggleHideDone,
  toggleShowArchived,
} from '../actions';
import { age } from '../age';
import type { ViewContext } from '../chrome';
import {
  BLOCKED_GLYPH,
  archiveLabel,
  assigneeLabel,
  buttonRows,
  fit,
  isBlocked,
  listed,
  marker,
  shortCodebase,
} from '../format';
import { FOOTER_CONTROLS, HEADER_ROWS, RELIST_LABEL, TABS_ROWS, footerKey } from '../shared';
import { viewItem } from '../show-item';
import { SORT_FOOTPRINT, sortLabel, sortRows } from '../sort';
import type { EpicRow, SortBy } from '../../types';
import type { ListLines, ListState } from './list-state';
import { childRows, openLink, pressRow, rowWindow } from './terminal-rows';
import { doneCount } from '../../recent-work/index';

const openChild = atom({ plugin: 'jira', key: 'openChild' } as const, null as string | null);

/** Follows an archived epic's summary. */
const ARCHIVED_MARK = ' (archived)';

type TerminalEpics = {
  state: ListState;
  /** The epics drawn, in the order drawn. */
  list: readonly EpicRow[];
  sortBy: SortBy;
  /** The key of the epic whose children are shown. */
  open: string | null;
  /** The keys of the stories whose sub-tasks are shown. */
  openStories: readonly string[];
  /** The key of the child whose actions are shown. */
  openedChild: string | null;
  /** The key of the element the focus ring last landed on. */
  ringKey: string | null;
  lines: ListLines;
  onPressEpic: (key: string) => void;
  onToggleStory: (key: string) => void;
};

/** The Epics tab on the terminal: a window of rows that follows the focus ring, over a pinned footer of controls. */
export function terminalEpics(
  $: EngineInterface,
  ctx: ViewContext,
  epics: TerminalEpics,
): RenderElement {
  const { P, Text, ui, bodyColumns, bodyRows } = ctx;
  const { Box, Button } = ui;
  const width = bodyColumns;
  const { state, list, sortBy, open, openStories, openedChild, ringKey, lines } = epics;
  const {
    epoch,
    scope,
    codebase: repo,
    isArchivedShown: archivedShown,
    isDoneHidden: doneHidden,
    busy,
    error,
    notice,
    stamp,
    now,
  } = state;
  const scopeLabel = scope === 'all' ? 'All repos' : `This repo · ${shortCodebase(repo) || 'none'}`;
  const filterLabel = scope === 'all' ? 'Filter: all repos' : 'Filter: this repo';
  const archivedLabel = archivedShown ? 'Archived: shown' : 'Archived: hidden';
  const doneLabel = doneHidden ? 'Done: hidden' : 'Done: shown';
  // The footer wraps where the pane is too narrow for its controls, and the rows it takes come off the list's.
  const footerRows = buttonRows(
    [filterLabel, archivedLabel, doneLabel, RELIST_LABEL, SORT_FOOTPRINT],
    width,
  );
  // Rows this view's own body spends besides the row window: its scope/stamp row always, the
  // error/notice row when shown, and one more reserved for the "N more rows" hint, which a
  // window this size might make true.
  const ownRows = 1 + (error !== null ? 1 : 0) + (notice !== null ? 1 : 0) + 1;
  // `bodyRows` is what `frame()` sizes the whole pane to; `viewportRows` is the terminal's own row
  // count and runs well ahead of it once other chrome (the composer, banners) shares the screen.
  const room = Math.max(3, (bodyRows ?? 24) - ownRows - footerRows - HEADER_ROWS - TABS_ROWS);

  const rows: RenderElement[] = [];
  // Where each row-opening key sits in `rows`, so the window below can follow whichever one
  // the focus ring last landed on, not only the row a press opened.
  const focusIndex = new Map<string, number>();
  let openIndex = -1;
  for (const epic of list) {
    const total = epic.children.length;
    const done = doneCount(epic.children);
    const mark = marker(epic.status.category);
    const isOpen = open === epic.key;
    const aside = epic.isArchived;
    const toneOf = (color: (typeof P)['text']) => (aside ? P.dim : color);
    if (isOpen) openIndex = rows.length;
    focusIndex.set(epic.key, rows.length);
    const touched = age(epic.touchedAt, now);
    const prefix = `${isOpen ? '▾' : '▸'} ${mark.glyph} ${epic.key.padEnd(11)} ${`${done}/${total}`.padEnd(6)} ${touched.padEnd(4)} `;
    rows.push(
      pressRow(ctx, {
        key: epic.key,
        onPress: () => epics.onPressEpic(epic.key),
        indent: 0,
        isOpen,
        mark: { glyph: mark.glyph, color: toneOf(P[mark.color]) },
        dim: aside,
        cells: [
          <Text dimColor mono>{` ${`${done}/${total}`.padEnd(6)} ${touched.padEnd(4)} `}</Text>,
          <Text dimColor={aside}>
            {fit(epic.summary, width - prefix.length - (aside ? ARCHIVED_MARK.length : 0))}
          </Text>,
          aside && <Text dimColor>{ARCHIVED_MARK}</Text>,
        ],
      }),
    );
    if (!isOpen) continue;
    rows.push(<Text dimColor>{`    ${epic.status.name} · ${assigneeLabel(epic.assignee)}`}</Text>);
    // Above the children, so they stay on screen however many children there are.
    // Open, Refresh, Graph, View and Archive sit on one row below the epic: a focus landing on
    // any of them should keep that same row in the window.
    for (const k of [
      `open:${epic.key}`,
      `refresh:${epic.key}`,
      `graph:${epic.key}`,
      `view:${epic.key}`,
      `archive:${epic.key}`,
    ]) {
      focusIndex.set(k, rows.length);
    }
    rows.push(
      <Box gap={1} marginLeft={4}>
        {openLink(ctx, epic)}
        <Button
          key={`refresh:${epic.key}`}
          hotkey="r"
          dimColor={busy === epic.key}
          onPress={() => {
            if (busy !== epic.key) void refreshWorkItem($, epic);
          }}
        >
          {busy === epic.key ? 'Refreshing...' : 'Refresh'}
        </Button>
        <Button key={`graph:${epic.key}`} hotkey="g" onPress={() => void openGraph($, epic.key)}>
          Graph
        </Button>
        <Button key={`view:${epic.key}`} hotkey="v" onPress={() => void viewItem($, epic)}>
          View
        </Button>
        <Button
          key={`archive:${epic.key}`}
          hotkey="x"
          onPress={() =>
            void archiveItem(
              $,
              { list: 'epics', siteUrl: epic.siteUrl, key: epic.key },
              { isArchived: !epic.isArchived },
            )
          }
        >
          {archiveLabel(epic.isArchived)}
        </Button>
      </Box>,
    );
    const byKey = new Map(epic.children.map((child) => [child.key, child]));
    const shownChildren = sortRows(listed(epic.children, doneHidden), sortBy);
    for (const child of shownChildren) {
      rows.push(
        ...childRows($, ctx, {
          child,
          aside,
          hideDone: doneHidden,
          flag: isBlocked(child, byKey) ? BLOCKED_GLYPH : ' ',
          indent: 2,
          subtaskIndent: 6,
          actions: {
            isOpen: openedChild === child.key,
            onToggle: () =>
              void runPaneAction($, 'rowToggled', async () => {
                await update($, openChild, (cur) => (cur === child.key ? null : child.key));
              }),
            isBusy: busy === child.key,
          },
          storyOpen: openStories.includes(child.key),
          onToggleSubtasks: () => epics.onToggleStory(child.key),
        }),
      );
    }
    if (epic.children.length === 0) rows.push(<Text dimColor>{'  no children recorded'}</Text>);
    const hiddenChildren = epic.children.length - shownChildren.length;
    if (hiddenChildren > 0) rows.push(<Text dimColor>{`  ${hiddenChildren} Done hidden`}</Text>);
  }

  // The pinned Filter/Archived/Done/Re-list buttons sit right below the last row: a focus landing
  // on one of them keeps the window on the list's tail, not a reset to its top.
  for (const name of FOOTER_CONTROLS) focusIndex.set(footerKey(name, epoch), rows.length);
  focusIndex.set('relist', rows.length);
  // The Sort button is the one that holds the window at the list's top instead: the rows a
  // pick brought forward are the ones to see.
  focusIndex.set(footerKey('sort', epoch), 0);

  // Anchors the window on whichever row the focus ring last landed on; a press that opened a row
  // without moving the ring (or no focus yet) falls back to that row instead.
  const focusedIndex = ringKey !== null ? (focusIndex.get(ringKey) ?? -1) : -1;
  const anchorIndex = focusedIndex !== -1 ? focusedIndex : openIndex;
  // Scrolls by the least needed to keep the anchor in view, at the window's far edge once it's
  // past the fold: anchorIndex - 1 would jump the window so the anchor lands a row below the top,
  // revealing several rows at once the first time the list needs to scroll.
  const start = Math.max(0, anchorIndex - room + 1);
  const below = Math.max(0, rows.length - (start + room));
  const hasMore = below > 0;

  const footerRow = (
    <Box gap={1} flexWrap="wrap">
      <Button key={footerKey('filter', epoch)} hotkey="f" onPress={() => void toggleFilter($)}>
        {filterLabel}
      </Button>
      <Button
        key={footerKey('archived', epoch)}
        hotkey="h"
        onPress={() => void toggleShowArchived($)}
      >
        {archivedLabel}
      </Button>
      <Button key={footerKey('done', epoch)} hotkey="d" onPress={() => void toggleHideDone($)}>
        {doneLabel}
      </Button>
      <Button key="relist" hotkey="l" onPress={() => void pressRelist($)}>
        {RELIST_LABEL}
      </Button>
      {/* A cycling button, not a Select: `nextSort` says why. */}
      <Button key={footerKey('sort', epoch)} hotkey="s" onPress={() => void cycleSort($, 'list')}>
        {sortLabel(sortBy)}
      </Button>
    </Box>
  );

  return ctx.frame(
    <Box flexDirection="column" width="100%" backgroundColor={P.background}>
      <Box justifyContent="space-between">
        <Text bold>{fit(scopeLabel, Math.max(0, width - stamp.length - 1))}</Text>
        <Text dimColor>{stamp}</Text>
      </Box>
      {lines.errorLine}
      {lines.emptyLine}
      {rowWindow(ctx, rows, { room, start })}
      {hasMore && <Text dimColor>{`${below} more rows; expand an epic to scroll to it`}</Text>}
      {lines.noticeLine}
    </Box>,
    footerRow,
  );
}

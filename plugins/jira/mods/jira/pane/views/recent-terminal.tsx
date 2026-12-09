import { atom, update } from 'claude-code';
import type { EngineInterface, RenderElement } from 'claude-code';

import { runPaneAction } from '../../analytics/index';
import {
  archiveItem,
  cycleSort,
  pressRelist,
  toggleFilter,
  refreshWorkItem,
  toggleHideDone,
  toggleShowArchived,
} from '../actions';
import { age } from '../age';
import type { ViewContext } from '../chrome';
import {
  archiveLabel,
  assigneeLabel,
  buttonRows,
  fit,
  listed,
  marker,
  shortCodebase,
} from '../format';
import { FOOTER_CONTROLS, HEADER_ROWS, RELIST_LABEL, TABS_ROWS, footerKey } from '../shared';
import { viewItem } from '../show-item';
import { SORT_FOOTPRINT, sortLabel, sortRows } from '../sort';
import type { RecentGroup, RecentRow, SortBy } from '../../types';
import type { ListLines, ListState } from './list-state';
import { childRows, openLink, pressRow, rowWindow } from './terminal-rows';

const collapsedProjects = atom(
  { plugin: 'jira', key: 'collapsedProjects' } as const,
  [] as string[],
);

/** Follows an archived item's summary. */
const ARCHIVED_MARK = ' (archived)';

type ShownGroup = Pick<RecentGroup, 'projectKey'> & { readonly items: readonly RecentRow[] };

type ListingRow =
  | { readonly kind: 'group'; readonly group: ShownGroup; readonly isCollapsed: boolean }
  | { readonly kind: 'item'; readonly item: RecentRow };

type TerminalRecent = {
  state: ListState;
  /** The projects drawn, each with the items shown. */
  groups: readonly ShownGroup[];
  sortBy: SortBy;
  /** The key of the item whose actions and sub-tasks are shown. */
  open: string | null;
  /** The keys of the projects whose items are not listed. */
  collapsed: readonly string[];
  /** The key of the element the focus ring last landed on. */
  ringKey: string | null;
  lines: ListLines;
  onToggleItem: (key: string) => void;
};

/** The Recent work tab on the terminal: the items by project, in a window of rows that follows the focus ring. */
export function terminalRecent(
  $: EngineInterface,
  ctx: ViewContext,
  recent: TerminalRecent,
): RenderElement {
  const { P, Text, ui, bodyColumns, bodyRows } = ctx;
  const { Box, Button } = ui;
  const width = bodyColumns;
  const { state, groups, sortBy, open, collapsed, ringKey, lines } = recent;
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
  // The listing in row order: each project's header, then its items unless it is collapsed.
  const listing = groups.flatMap((group): ListingRow[] => {
    const isCollapsed = collapsed.includes(group.projectKey);
    const items = isCollapsed ? [] : sortRows(group.items, sortBy);
    return [
      { kind: 'group', group, isCollapsed },
      ...items.map((item): ListingRow => ({ kind: 'item', item })),
    ];
  });
  for (const entry of listing) {
    if (entry.kind === 'group') {
      const { group, isCollapsed } = entry;
      focusIndex.set(`project:${group.projectKey}`, rows.length);
      rows.push(
        <Button
          key={`project:${group.projectKey}`}
          plain
          onPress={() =>
            runPaneAction($, 'rowToggled', async () => {
              await update($, collapsedProjects, (cur) =>
                cur.includes(group.projectKey)
                  ? cur.filter((k) => k !== group.projectKey)
                  : [...cur, group.projectKey],
              );
            })
          }
        >
          <Text bold>{`${isCollapsed ? '▸' : '▾'} ${group.projectKey}`}</Text>
          <Text dimColor>{` (${group.items.length})`}</Text>
        </Button>,
      );
      continue;
    }
    const { item } = entry;
    const isOpen = open === item.key;
    if (isOpen) openIndex = rows.length;
    focusIndex.set(item.key, rows.length);
    const aside = item.isArchived;
    const mark = marker(item.status.category);
    const touched = age(item.touchedAt, now);
    const prefix = `  ${isOpen ? '▾' : '▸'} ${mark.glyph} ${item.key.padEnd(11)} ${touched.padEnd(4)} `;
    rows.push(
      pressRow(ctx, {
        key: item.key,
        onPress: () => recent.onToggleItem(item.key),
        indent: 2,
        isOpen,
        mark: { glyph: mark.glyph, color: aside ? P.dim : P[mark.color] },
        dim: aside,
        cells: [
          <Text dimColor mono>{` ${touched.padEnd(4)} `}</Text>,
          <Text dimColor={aside}>
            {fit(item.summary, width - prefix.length - (aside ? ARCHIVED_MARK.length : 0))}
          </Text>,
          aside && <Text dimColor>{ARCHIVED_MARK}</Text>,
        ],
      }),
    );
    if (!isOpen) continue;
    rows.push(
      <Text
        dimColor
      >{`      ${item.status.name} · ${assigneeLabel(item.assignee)} · ${item.type.name}`}</Text>,
    );
    // Open, Refresh, View and Archive sit on one row below the item: a focus landing on any of
    // them should keep that same row in the window.
    for (const k of [
      `open:${item.key}`,
      `refresh:${item.key}`,
      `view:${item.key}`,
      `archive:${item.key}`,
    ]) {
      focusIndex.set(k, rows.length);
    }
    rows.push(
      <Box gap={1} marginLeft={6}>
        {openLink(ctx, item)}
        <Button
          key={`refresh:${item.key}`}
          hotkey="r"
          dimColor={busy === item.key}
          onPress={() => {
            if (busy !== item.key) void refreshWorkItem($, item);
          }}
        >
          Refresh
        </Button>
        <Button key={`view:${item.key}`} hotkey="v" onPress={() => void viewItem($, item)}>
          View
        </Button>
        <Button
          key={`archive:${item.key}`}
          hotkey="x"
          onPress={() =>
            void archiveItem(
              $,
              { list: 'recent', siteUrl: item.siteUrl, key: item.key },
              { isArchived: !aside },
            )
          }
        >
          {archiveLabel(aside)}
        </Button>
      </Box>,
    );
    for (const sub of listed(item.subtasks ?? [], doneHidden)) {
      rows.push(
        ...childRows($, ctx, {
          child: sub,
          aside,
          flag: ' ',
        }),
      );
    }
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
      <Button key={footerKey('sort', epoch)} hotkey="s" onPress={() => void cycleSort($, 'recent')}>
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
      {hasMore && <Text dimColor>{`${below} more rows; collapse a project`}</Text>}
      {lines.noticeLine}
    </Box>,
    footerRow,
  );
}

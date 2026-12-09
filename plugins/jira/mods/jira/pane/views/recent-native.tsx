import type { EngineInterface, RenderElement } from 'claude-code';

import { age, period, type Period } from '../age';
import type { ViewContext } from '../chrome';
import { assigneeLabel, listed } from '../format';
import { viewItem } from '../show-item';
import { sortDate, sortName, sortRows } from '../sort';
import type { RecentRow, SortBy } from '../../types';
import { actionLinks, listedItemActions } from './action-links';
import { listControls } from './list-controls';
import type { ListLines, ListState } from './list-state';
import { headedRow, itemRow } from './native-rows';
import { doneCount } from '../../recent-work/index';

/** The periods in the order drawn, each with the heading over its rows. */
const PERIODS: readonly { period: Period; heading: string }[] = [
  { period: 'day', heading: 'Last 24 hours' },
  { period: 'week', heading: 'Last 7 days' },
  { period: 'earlier', heading: 'Earlier' },
];

type NativeRecent = {
  state: ListState;
  /** The projects listed, each with the items shown. */
  groups: ReadonlyArray<{ readonly items: readonly RecentRow[] }>;
  sortBy: SortBy;
  /** The key of the item whose actions and sub-tasks are shown. */
  open: string | null;
  lines: ListLines;
  onToggleItem: (key: string) => void;
};

/** The Recent work tab off the terminal: one list, newest first, under a heading for each period its sort date falls in. */
export function nativeRecent(
  $: EngineInterface,
  ctx: ViewContext,
  recent: NativeRecent,
): RenderElement {
  const { lines, sortBy, state } = recent;
  const items = sortRows(
    recent.groups.flatMap((group) => group.items),
    sortBy,
  );
  return ctx.frame(
    <ctx.ui.Box flexDirection="column" width="100%">
      {lines.errorLine}
      {lines.emptyLine}
      {PERIODS.flatMap(({ period: which, heading }) => {
        const inPeriod = items.filter(
          (item) => period(sortDate(item, sortBy), state.now) === which,
        );
        if (inPeriod.length === 0) return [];
        return [
          <ctx.ui.Box key={`period:${which}`} marginTop="md" flexShrink={0}>
            <ctx.Text size="footnote" weight="semibold" dimColor>
              {heading}
            </ctx.Text>
          </ctx.ui.Box>,
          ...inPeriod.map((item) => recentRow($, ctx, { recent, item })),
        ];
      })}
      {lines.noticeLine}
    </ctx.ui.Box>,
    listControls($, ctx, { which: 'recent', sortBy, state }),
  );
}

type ItemOfRecent = { readonly recent: NativeRecent; readonly item: RecentRow };

function recentRow(
  $: EngineInterface,
  ctx: ViewContext,
  { recent, item }: ItemOfRecent,
): RenderElement {
  const isOpen = recent.open === item.key;
  return headedRow(ctx, {
    key: item.key,
    summary: item.summary,
    status: item.status,
    facts: factsLine(item, recent),
    isAside: item.isArchived,
    isOpen,
    onToggle: () => recent.onToggleItem(item.key),
    title: { label: `View ${item.key}`, onPress: () => void viewItem($, item) },
    under: isOpen
      ? [recentActions($, ctx, { recent, item }), subtaskRows($, ctx, { recent, item })]
      : [],
  });
}

/** The line beside the lozenge: the type, who has the item, the date the list is sorted by, and its sub-tasks. */
function factsLine(item: RecentRow, { sortBy, state }: NativeRecent): string {
  const sorted = sortDate(item, sortBy);
  const subtasks = item.subtasks ?? [];
  return [
    item.type.name,
    assigneeLabel(item.assignee),
    ...(sorted === undefined
      ? []
      : [`${sortName(sortBy).toLowerCase()} ${age(sorted, state.now)} ago`]),
    ...(subtasks.length === 0
      ? []
      : [`${doneCount(subtasks)} of ${subtasks.length} sub-tasks done`]),
    ...(item.isArchived ? ['archived'] : []),
  ].join(' · ');
}

function recentActions(
  $: EngineInterface,
  ctx: ViewContext,
  { recent, item }: ItemOfRecent,
): RenderElement {
  const isBusy = recent.state.busy === item.key;
  const { open, refresh, archive } = listedItemActions($, { list: 'recent', item, isBusy });
  return actionLinks(ctx, `actions:${item.key}`, [open, refresh, archive]);
}

function subtaskRows(
  $: EngineInterface,
  ctx: ViewContext,
  { recent, item }: ItemOfRecent,
): RenderElement {
  return (
    <ctx.ui.Box key={`subtasks:${item.key}`} flexDirection="column">
      {listed(item.subtasks ?? [], recent.state.isDoneHidden).map((subtask) =>
        itemRow($, ctx, {
          id: `${item.key}:${subtask.key}`,
          item: subtask,
          isAside: item.isArchived,
          isBlocked: false,
          toggle: null,
        }),
      )}
    </ctx.ui.Box>
  );
}

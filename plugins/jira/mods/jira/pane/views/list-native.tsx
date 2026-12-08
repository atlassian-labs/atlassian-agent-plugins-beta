import { atom, update } from 'claude-code';
import type { EngineInterface, RenderElement } from 'claude-code';

import { runPaneAction } from '../../analytics/index';
import { age } from '../age';
import type { ViewContext } from '../chrome';
import { assigneeLabel, isBlocked, listed } from '../format';
import { CYCLE_NOTE, NO_CHILDREN_NOTE, NO_LINKS_NOTE, unknownLinksNote } from '../link-notes';
import { viewItem } from '../show-item';
import { sortRows } from '../sort';
import { tree, type Tree } from '../tree';
import type { ChildOrder, EpicRow, SortBy } from '../../types';
import { actionLinks, listedItemActions } from './action-links';
import { listControls } from './list-controls';
import type { ListLines, ListState } from './list-state';
import { DEPTH_INDENT, headedRow, itemRow } from './native-rows';
import { doneCount } from '../../recent-work/index';

const childOrder = atom({ plugin: 'jira', key: 'childOrder' } as const, 'listed' as ChildOrder);

type NativeEpics = {
  state: ListState;
  /** The epics drawn, in the order drawn. */
  list: readonly EpicRow[];
  sortBy: SortBy;
  /** The key of the epic whose children are shown. */
  open: string | null;
  /** The keys of the stories whose sub-tasks are shown. */
  openStories: readonly string[];
  order: ChildOrder;
  lines: ListLines;
  onPressEpic: (key: string) => void;
  onToggleStory: (key: string) => void;
};

type Child = EpicRow['children'][number];

/** The Epics tab off the terminal: each epic a title over a line of facts, its children under it while open. */
export function nativeEpics(
  $: EngineInterface,
  ctx: ViewContext,
  epics: NativeEpics,
): RenderElement {
  const { lines } = epics;
  return ctx.frame(
    <ctx.ui.Box flexDirection="column" width="100%">
      {lines.errorLine}
      {lines.emptyLine}
      {epics.list.map((epic) => epicRow($, ctx, { epics, epic }))}
      {lines.noticeLine}
    </ctx.ui.Box>,
    listControls($, ctx, { which: 'list', sortBy: epics.sortBy, state: epics.state }),
  );
}

type EpicOfList = { readonly epics: NativeEpics; readonly epic: EpicRow };

function epicRow($: EngineInterface, ctx: ViewContext, { epics, epic }: EpicOfList): RenderElement {
  const isOpen = epics.open === epic.key;
  const onPress = () => epics.onPressEpic(epic.key);
  const facts = [
    assigneeLabel(epic.assignee),
    `${doneCount(epic.children)} of ${epic.children.length} done`,
    age(epic.touchedAt, epics.state.now),
    ...(epic.isArchived ? ['archived'] : []),
  ].join(' · ');
  return headedRow(ctx, {
    key: epic.key,
    summary: epic.summary,
    status: epic.status,
    facts,
    isAside: epic.isArchived,
    isOpen,
    onToggle: onPress,
    title: { label: `${isOpen ? 'Shut' : 'Open'} ${epic.key}`, onPress },
    under: isOpen
      ? [
          epicActions($, ctx, { epic, isBusy: epics.state.busy === epic.key, order: epics.order }),
          epicChildren($, ctx, { epics, epic }),
        ]
      : [],
  });
}

function epicActions(
  $: EngineInterface,
  ctx: ViewContext,
  {
    epic,
    isBusy,
    order,
  }: { readonly epic: EpicRow; readonly isBusy: boolean; readonly order: ChildOrder },
): RenderElement {
  const { open, refresh, archive } = listedItemActions($, { list: 'epics', item: epic, isBusy });
  return actionLinks(ctx, `actions:${epic.key}`, [
    open,
    { kind: 'press', id: 'view', label: 'View', onPress: () => void viewItem($, epic) },
    refresh,
    {
      kind: 'press',
      id: 'order',
      label: order === 'blocking' ? 'List order' : 'Blocking order',
      onPress: () =>
        void runPaneAction($, 'childOrderChanged', async () => {
          await update($, childOrder, (current) =>
            current === 'blocking' ? 'listed' : 'blocking',
          );
        }),
    },
    archive,
  ]);
}

function epicChildren(
  $: EngineInterface,
  ctx: ViewContext,
  { epics, epic }: EpicOfList,
): RenderElement {
  const { Text, ui } = ctx;
  const byKey = new Map(epic.children.map((child) => [child.key, child]));
  const shown = sortRows(listed(epic.children, epics.state.isDoneHidden), epics.sortBy);
  const hidden = epic.children.length - shown.length;
  const { placed, layout } = placedChildren(shown, epics.order);
  const unknown = shown.filter((child) => child.blockedBy === undefined).length;
  const note = (text: string) => (
    <Text size="footnote" dimColor>
      {text}
    </Text>
  );
  return (
    <ui.Box key={`children:${epic.key}`} flexDirection="column">
      {placed.map(({ child, depth }) =>
        storyRows($, ctx, {
          child,
          depth,
          isAside: epic.isArchived,
          isBlocked: isBlocked(child, byKey),
          isDoneHidden: epics.state.isDoneHidden,
          isStoryOpen: epics.openStories.includes(child.key),
          onToggleStory: epics.onToggleStory,
        }),
      )}
      {epic.children.length === 0 && note(NO_CHILDREN_NOTE)}
      {hidden > 0 && note(`${hidden} done hidden`)}
      {layout !== null && layout.edges.length === 0 && shown.length > 0 && note(NO_LINKS_NOTE)}
      {layout !== null && layout.hasCycle && note(CYCLE_NOTE)}
      {layout !== null && unknown > 0 && note(unknownLinksNote(unknown, shown.length))}
    </ui.Box>
  );
}

type Placed = { readonly child: Child; readonly depth: number };

/** The children in the order drawn, each with how far under its blocker it sits, and the layout where one was made. */
function placedChildren(
  shown: readonly Child[],
  order: ChildOrder,
): { placed: Placed[]; layout: Tree | null } {
  if (order === 'listed')
    return { placed: shown.map((child) => ({ child, depth: 0 })), layout: null };
  const byKey = new Map(shown.map((child) => [child.key, child]));
  const layout = tree(shown);
  const placed = layout.rows.flatMap((row) => {
    const child = byKey.get(row.key);
    return row.kind === 'node' && child !== undefined ? [{ child, depth: row.depth }] : [];
  });
  return { placed, layout };
}

type ChildRow = {
  child: Child;
  /** Levels the child sits under the items that block it; 0 in the list's own order. */
  depth: number;
  /** Draws the rows dim, as an archived epic's are. */
  isAside: boolean;
  /** Whether an unfinished item in the epic blocks the child. */
  isBlocked: boolean;
  isDoneHidden: boolean;
  /** Whether the story's sub-tasks are listed under it. */
  isStoryOpen: boolean;
  onToggleStory: (key: string) => void;
};

/** One child row, and its sub-task rows where the story is open. */
function storyRows($: EngineInterface, ctx: ViewContext, row: ChildRow): RenderElement {
  const { ui } = ctx;
  const { child } = row;
  const subtasks = child.subtasks ?? [];
  const toggle =
    subtasks.length === 0 ? null : (
      <ui.Button key={`subtasks:${child.key}`} plain onPress={() => row.onToggleStory(child.key)}>
        {`${doneCount(subtasks)}/${subtasks.length} sub-tasks`}
      </ui.Button>
    );
  return (
    <ui.Box key={`child:${child.key}`} flexDirection="column" marginLeft={row.depth * DEPTH_INDENT}>
      {itemRow($, ctx, {
        id: child.key,
        item: child,
        isAside: row.isAside,
        isBlocked: row.isBlocked,
        toggle,
      })}
      {row.isStoryOpen && (
        <ui.Box flexDirection="column" marginLeft="md">
          {listed(subtasks, row.isDoneHidden).map((subtask) =>
            itemRow($, ctx, {
              id: `${child.key}:${subtask.key}`,
              item: subtask,
              isAside: row.isAside,
              isBlocked: false,
              toggle: null,
            }),
          )}
        </ui.Box>
      )}
    </ui.Box>
  );
}

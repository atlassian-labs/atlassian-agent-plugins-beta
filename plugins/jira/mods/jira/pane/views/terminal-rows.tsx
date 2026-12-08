import type { EngineInterface, RenderElement } from 'claude-code';

import { browseUrl, type WorkItemReference } from '../../store/index';
import { refreshWorkItem } from '../actions';
import type { ViewContext } from '../chrome';
import { ASSIGNEE_WIDTH, assigneeLabel, fit, listed, marker } from '../format';
import { viewItem } from '../show-item';
import type { Row } from '../../types';
import { isDone } from '../../recent-work/index';

export type ChildRowOptions = {
  /** Draws the row dim, as an archived epic's rows are. */
  aside: boolean;
  /** `⊘` where an unfinished sibling blocks the child, else a space. */
  flag: string;
  /** Leaves the story's done sub-tasks out of the rows listed; its count still counts them. */
  hideDone?: boolean;
  /** Whether the story's sub-tasks are listed under it; default shut. */
  storyOpen?: boolean;
  /** Flips `storyOpen`, the atom that holds it being the calling view's; without it no toggle is drawn. */
  onToggleSubtasks?: () => void;
  /** Leading spaces of the child row; default 6, where a sub-task row under a Recent work item sits. */
  indent?: number;
  /** Leading spaces of a story's sub-task rows; default 10. */
  subtaskIndent?: number;
  /**
   * Makes the child row click to reveal its Open, Refresh and View row, as a Recent work row does;
   * without it the child's key opens the item pane, as a sub-task's does.
   */
  actions?: {
    isOpen: boolean;
    onToggle: () => void;
    isBusy: boolean;
  };
};

/** The Open entry of an action row: an accent-coloured link to the item in Jira. */
export function openLink(ctx: ViewContext, reference: WorkItemReference): RenderElement {
  const { ui, Text, P } = ctx;
  return (
    <ui.Link key={`open:${reference.key}`} href={browseUrl(reference)}>
      <Text color={P.accent}>Open</Text>
    </ui.Link>
  );
}

/** Columns a work item key is padded to, so what follows it lines up. */
const KEY_WIDTH = 11;

export type PressRow = {
  /** The item's key: the Button's address and the start of its label. */
  key: string;
  onPress: () => void;
  /** Columns the row sits in from the left edge. */
  indent: number;
  /** Whether the row's detail is shown: the arrow points down and the key is bold. */
  isOpen: boolean;
  /** The status mark and its colour, which the arrow shares. */
  mark: { glyph: string; color: string };
  /** The blocked flag and its colour, where the row has the column: the glyph is a space on a row not blocked. */
  flag?: { glyph: string; color: string };
  dim: boolean;
  /** What follows the key and the flag: counts, an age, the summary. */
  cells: Array<RenderElement | false>;
};

/** A terminal row that a press opens or shuts: one Button, its indent and columns made of spaces. */
export function pressRow(ctx: ViewContext, row: PressRow): RenderElement {
  const { Text, ui } = ctx;
  const arrow = row.isOpen ? '▾' : '▸';
  // The flag's colour is for its mark alone: the Button inverts under the pointer or the focus,
  // where a space in that colour shows as a block.
  const isFlagged = row.flag !== undefined && row.flag.glyph.trim() !== '';
  return (
    <ui.Button key={row.key} plain onPress={row.onPress}>
      <Text color={row.mark.color}>{`${' '.repeat(row.indent)}${arrow} ${row.mark.glyph} `}</Text>
      <Text mono bold={row.isOpen} dimColor={row.dim}>
        {row.key.padEnd(KEY_WIDTH)}
      </Text>
      {row.flag !== undefined && <Text> </Text>}
      {row.flag !== undefined && (
        <Text color={isFlagged ? row.flag.color : undefined}>{row.flag.glyph}</Text>
      )}
      {row.flag !== undefined && <Text> </Text>}
      {row.cells}
    </ui.Button>
  );
}

/** One child row, and its sub-task rows where the story is open. */
export function childRows(
  $: EngineInterface,
  ctx: ViewContext,
  {
    child,
    ...options
  }: ChildRowOptions & { readonly child: Row & { readonly subtasks?: readonly Row[] } },
): RenderElement[] {
  const { P, Text, ui, bodyColumns: width } = ctx;
  const { Box, Button } = ui;
  const { aside, flag, onToggleSubtasks, storyOpen = false, actions } = options;
  const indent = options.indent ?? 6;
  const pad = ' '.repeat(indent);
  // A revealed row sits under the child's key, past the indent, arrow and glyph.
  const revealPad = indent + 4;
  const subPad = ' '.repeat(options.subtaskIndent ?? 10);
  const toneOf = (color: (typeof P)['text']) => (aside ? P.dim : color);
  const rows: RenderElement[] = [];
  const childMark = marker(child.status.category);
  const childAssignee = assigneeLabel(child.assignee).padEnd(ASSIGNEE_WIDTH);
  const lead = actions
    ? `${pad}${actions.isOpen ? '▾' : '▸'} ${childMark.glyph} `
    : `${pad}${childMark.glyph} `;
  // A row that reveals actions leaves its assignee to the detail line the reveal draws.
  const assigneeCell = actions ? '' : ` ${childAssignee} `;
  const head = `${lead}${child.key.padEnd(KEY_WIDTH)}${assigneeCell}${actions ? ' ' : ''}${flag} `;
  // A story's sub-tasks sit collapsed under it; its count is over its own sub-tasks, not the epic's.
  const subtasks = child.subtasks ?? [];
  const subtaskDone = subtasks.filter(isDone).length;
  const hasToggle = subtasks.length > 0 && onToggleSubtasks !== undefined;
  const toggle = `${storyOpen ? '▾' : '▸'} ${subtaskDone}/${subtasks.length} sub-tasks`;
  const summary = (
    <Text wrap="truncate" dimColor={aside}>
      {fit(child.summary, width - head.length - (hasToggle ? toggle.length + 1 : 0))}
    </Text>
  );
  const toggleButton = hasToggle && (
    <Button key={`subtasks:${child.key}`} plain onPress={onToggleSubtasks}>
      <Text dimColor>{` ${toggle}`}</Text>
    </Button>
  );
  rows.push(
    <Box key={`child:${child.key}`} flexDirection="row" flexShrink={0}>
      {actions ? (
        pressRow(ctx, {
          key: child.key,
          onPress: actions.onToggle,
          indent,
          isOpen: actions.isOpen,
          mark: { glyph: childMark.glyph, color: toneOf(P[childMark.color]) },
          flag: { glyph: flag, color: toneOf(P.error) },
          dim: aside,
          cells: [summary],
        })
      ) : (
        <>
          <Text color={toneOf(P[childMark.color])}>{lead}</Text>
          {viewKey($, ctx, { item: child, dim: aside })}
          <Text>{keyPad(child.key)}</Text>
          <Text dimColor>{` ${childAssignee} `}</Text>
          <Text color={toneOf(P.error)}>{`${flag} `}</Text>
          {summary}
        </>
      )}
      {toggleButton}
    </Box>,
  );
  if (actions?.isOpen) {
    rows.push(
      <Text key={`detail:${child.key}`} dimColor>
        {`${' '.repeat(revealPad)}${child.status.name} · ${assigneeLabel(child.assignee)} · ${child.type.name}`}
      </Text>,
    );
    rows.push(
      <Box key={`actions:${child.key}`} gap={1} marginLeft={revealPad}>
        {openLink(ctx, child)}
        <Button
          key={`refresh:${child.key}`}
          dimColor={actions.isBusy}
          onPress={() => {
            if (!actions.isBusy) void refreshWorkItem($, child);
          }}
        >
          {actions.isBusy ? 'Refreshing...' : 'Refresh'}
        </Button>
        <Button key={`view:${child.key}`} onPress={() => void viewItem($, child)}>
          View
        </Button>
      </Box>,
    );
  }
  if (subtasks.length > 0 && storyOpen) {
    for (const sub of listed(subtasks, options.hideDone === true)) {
      const subMark = marker(sub.status.category);
      const assignee = assigneeLabel(sub.assignee).padEnd(ASSIGNEE_WIDTH);
      const subHead = `${subPad}${subMark.glyph} ${sub.key.padEnd(KEY_WIDTH)} ${assignee} `;
      rows.push(
        <Box key={`subtask:${child.key}:${sub.key}`} flexDirection="row" flexShrink={0}>
          <Text color={toneOf(P[subMark.color])}>{`${subPad}${subMark.glyph} `}</Text>
          {viewKey($, ctx, { item: sub, dim: aside })}
          <Text>{keyPad(sub.key)}</Text>
          <Text dimColor>{` ${assignee} `}</Text>
          <Text wrap="truncate" dimColor={aside}>
            {fit(sub.summary, width - subHead.length)}
          </Text>
        </Box>,
      );
    }
  }
  return rows;
}

/** A work item's key as the press that shows the item. */
export function viewKey(
  $: EngineInterface,
  ctx: ViewContext,
  { item, dim }: { readonly item: WorkItemReference; readonly dim: boolean },
): RenderElement {
  const { Text, ui } = ctx;
  return (
    <ui.Button
      key={`view:${item.key}`}
      plain
      hover={{ dimColor: false }}
      onPress={() => void viewItem($, item)}
    >
      <Text underline dimColor={dim}>
        {item.key}
      </Text>
    </ui.Button>
  );
}

/** The spaces after a key that fill its column. */
export function keyPad(key: string): string {
  return ' '.repeat(Math.max(0, KEY_WIDTH - key.length));
}

/** A terminal list's rows: all drawn, so arrow-key focus can reach every one, behind a window of `room` rows that starts at `start`. */
export function rowWindow(
  ctx: ViewContext,
  rows: RenderElement[],
  { room, start }: { readonly room: number; readonly start: number },
): RenderElement {
  const { Box } = ctx.ui;
  return (
    <Box flexDirection="column" height={room} overflow="hidden" flexShrink={0}>
      <Box flexDirection="column" marginTop={-start} flexShrink={0}>
        {rows}
      </Box>
    </Box>
  );
}

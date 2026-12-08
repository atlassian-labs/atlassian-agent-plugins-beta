import type { EngineInterface, RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import { BLOCKED_GLYPH, assigneeLabel, marker } from '../format';
import { viewItem } from '../show-item';
import {
  BUTTON_HEIGHT,
  LOZENGE_HEIGHT,
  PICK_MARK_SIZE,
  STATUS_MARK_SIZE,
  SWITCH_HEIGHT,
  SWITCH_WIDTH,
  buttonSvg,
  buttonWidth,
  lozengeSvg,
  lozengeWidth,
  pickMarkSvg,
  statusMarkSvg,
  switchSvg,
  type ButtonState,
  type PickState,
  type SwitchState,
} from '../vectors';
import type { Row, Status } from '../../types';
import { isDone } from '../../recent-work/index';

/** The status as a lozenge: its name on its category's tint. */
export function lozenge(ctx: ViewContext, status: Status): RenderElement {
  const drawn = vector(ctx, {
    source: lozengeSvg(status.name, status.category),
    width: lozengeWidth(status.name),
    height: LOZENGE_HEIGHT,
    alt: `Status: ${status.name}`,
  });
  if (drawn !== null) return drawn;
  const mark = marker(status.category);
  return <ctx.Text color={ctx.P[mark.color]}>{`${mark.glyph} ${status.name}`}</ctx.Text>;
}

/** What a switch says to a reader that cannot see it, and where the surface draws no vectors. */
export const SWITCH_NAME: Record<SwitchState, string> = {
  off: 'Off',
  on: 'On',
  locked: 'On, locked',
};

/** An on/off switch as a drawing, or in words where the surface draws no vectors. */
export function switchMark(ctx: ViewContext, state: SwitchState): RenderElement {
  const drawn = vector(ctx, {
    source: switchSvg(state),
    width: SWITCH_WIDTH,
    height: SWITCH_HEIGHT,
    alt: SWITCH_NAME[state],
  });
  return drawn ?? <ctx.Text dimColor>{SWITCH_NAME[state]}</ctx.Text>;
}

/** What a pick mark says to a reader that cannot see it. */
export const PICK_NAME: Record<PickState, string> = { picked: 'Picked', unpicked: 'Not picked' };

/** A pick mark as a drawing, or as a dot where the surface draws no vectors. */
export function pickMark(ctx: ViewContext, state: PickState): RenderElement {
  const drawn = vector(ctx, {
    source: pickMarkSvg(state),
    width: PICK_MARK_SIZE,
    height: PICK_MARK_SIZE,
    alt: PICK_NAME[state],
  });
  return drawn ?? <ctx.Text>{state === 'picked' ? '●' : '○'}</ctx.Text>;
}

/** A view's main action: a green button drawn under its press, or the surface's own primary button where it draws no vectors or lays no box over another. */
export function mainButton(ctx: ViewContext, press: Press, state: ButtonState): RenderElement {
  const filler = pressFiller(buttonWidth(press.label));
  const drawn = ctx.hasPressArea
    ? vector(ctx, {
        source: buttonSvg(press.label, filler.width, state),
        width: filler.width,
        height: BUTTON_HEIGHT,
        alt: press.label,
      })
    : null;
  if (drawn === null)
    return (
      <ctx.ui.Button
        key={press.key}
        variant="primary"
        dimColor={state === 'busy'}
        label={press.label}
        onPress={press.onPress}
      />
    );
  const { Box, Button } = ctx.ui;
  const ringRoom = { paddingX: RING_ROOM.across, paddingY: RING_ROOM.down } as const;
  return (
    // The press is the size of the drawing, so its focus ring shows whole in the room around it.
    <Box
      flexShrink={0}
      overflow="hidden"
      {...ringRoom}
      marginX={-RING_ROOM.across}
      marginY={-RING_ROOM.down}
    >
      {drawn}
      <Box
        position="absolute"
        top={0}
        bottom={0}
        left={0}
        right={0}
        overflow="hidden"
        justifyContent="center"
        {...ringRoom}
      >
        <Box flexShrink={0} alignItems="stretch">
          <Button key={press.key} plain label={press.label} onPress={press.onPress}>
            <ctx.Text>{filler.spaces}</ctx.Text>
          </Button>
        </Box>
      </Box>
    </Box>
  );
}

/** The room the desktop's focus ring takes outside what it rings, in units. */
const RING_ROOM = { across: 0.3, down: 0.15 } as const;

/** The room the desktop's plain Button leaves each side of what it holds, in pixels. */
const PRESS_SIDE_ROOM = 6;

/** The width of an em space in the desktop's plain Button, in pixels. */
const PRESS_EM_SPACE_WIDTH = 13.85;

/** Em spaces that fill a plain Button at least `narrowest` pixels wide, and the width they make it: a label wider than its Button ends in an ellipsis. */
function pressFiller(narrowest: number): { spaces: string; width: number } {
  const count = Math.ceil((narrowest - PRESS_SIDE_ROOM * 2) / PRESS_EM_SPACE_WIDTH);
  return {
    spaces: '\u2003'.repeat(count),
    width: Math.round(PRESS_SIDE_ROOM * 2 + count * PRESS_EM_SPACE_WIDTH),
  };
}

/** The border of a card and the room inside it. */
export const CARD = { borderStyle: 'round', paddingX: 'md', paddingY: 'sm' } as const;

/** The room the control the desktop draws beside a field with no `submitLabel` takes, in units across: 24pt after an 8pt gap, at 8.8pt a unit. */
const ENTER_CONTROL_ROOM = (24 + 8) / 8.8;

/** Draws `field` wider than a box that clips it by the room its control for Enter takes, with room inside that box for the field's focus ring; `field` as it is where the surface draws no such control. */
export function clipEnterControl(ctx: ViewContext, field: RenderElement): RenderElement {
  if (!ctx.hasEnterControl) return field;
  const { Box } = ctx.ui;
  return (
    // A reversed row starts at its right edge, so focus on the clipped control cannot scroll it into view.
    <Box
      flexDirection="row-reverse"
      overflow="hidden"
      paddingX={RING_ROOM.across}
      paddingY={RING_ROOM.down}
      marginX={-RING_ROOM.across}
      marginY={-RING_ROOM.down}
    >
      <Box
        flexDirection="column"
        flexGrow={1}
        flexShrink={1}
        minWidth={0}
        marginRight={-ENTER_CONTROL_ROOM}
      >
        {field}
      </Box>
    </Box>
  );
}

/** How far a row sits in from the one it is under, in the surface's units. */
export const DEPTH_INDENT = 2;

type HeadedRow = {
  /** The item's key: the arrow Button's address. */
  key: string;
  summary: string;
  status: Status;
  /** What follows the lozenge, in small print. */
  facts: string;
  /** Draws the title dim, as an archived item's is. */
  isAside: boolean;
  isOpen: boolean;
  onToggle: () => void;
  /** What a press on the title does, and the words that name it. */
  title: { readonly label: string; readonly onPress: () => void };
  /** What the row draws under its facts. */
  under: readonly RenderElement[];
};

/** A list's top-level row: an arrow, then the key and title over a lozenge and a line of facts. */
export function headedRow(ctx: ViewContext, row: HeadedRow): RenderElement {
  const { Text, ui } = ctx;
  const { Box, Button } = ui;
  const titlePress = { key: `title:${row.key}`, ...row.title };
  const title = (
    <Text weight="semibold" dimColor={row.isAside} wrap="truncate-end">
      {row.summary}
    </Text>
  );
  return (
    <Box
      key={`row:${row.key}`}
      flexDirection="row"
      gap="sm"
      alignItems="flex-start"
      marginTop="sm"
      flexShrink={0}
    >
      <Button key={row.key} plain onPress={row.onToggle}>
        {row.isOpen ? '▾' : '▸'}
      </Button>
      <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
        <Box flexDirection="row" gap="xs" alignItems="center" overflow="hidden">
          {keyLabel(ctx, row.key)}
          {pressableText(ctx, titlePress, title)}
          {pressArea(ctx, titlePress)}
        </Box>
        <Box flexDirection="row" gap="sm" alignItems="center">
          {lozenge(ctx, row.status)}
          <Text size="footnote" dimColor>
            {row.facts}
          </Text>
        </Box>
        {row.under}
      </Box>
    </Box>
  );
}

type ItemRow = {
  /** Unique in the list: a sub-task's holds its parent's key, since the sub-task may also be a row of its own. */
  id: string;
  item: Row;
  isAside: boolean;
  /** Whether an unfinished item blocks this one. */
  isBlocked: boolean;
  /** The story's sub-task toggle, where the row has one. */
  toggle: RenderElement | null;
};

/** A child or sub-task: a mark where it is blocked, its status mark, its key, its summary as the press that shows the item, and who has it. */
export function itemRow($: EngineInterface, ctx: ViewContext, row: ItemRow): RenderElement {
  const { Text, P, ui } = ctx;
  const { Box, Button } = ui;
  const { item } = row;
  return (
    <Box key={`row:${row.id}`} flexDirection="row" gap="sm" alignItems="center" flexShrink={0}>
      <Box flexDirection="row" alignItems="center" flexShrink={0}>
        {/* One level wide on every row: a blocked row's mark sits under the status mark above it. */}
        <Box width={DEPTH_INDENT} flexShrink={0}>
          {row.isBlocked && (
            <Text size="footnote" color={P.error}>
              {BLOCKED_GLYPH}
            </Text>
          )}
        </Box>
        {statusMark(ctx, item.status)}
      </Box>
      {keyLabel(ctx, item.key)}
      <Box flexGrow={1} flexShrink={1} minWidth={0}>
        <Button key={row.id} plain onPress={() => void viewItem($, item)}>
          <Text dimColor={row.isAside || isDone(item)} wrap="truncate-end">
            {item.summary}
          </Text>
        </Button>
      </Box>
      {row.toggle}
      <Box flexShrink={0}>
        <Text size="footnote" color={P.dim}>
          {assigneeLabel(item.assignee)}
        </Text>
      </Box>
    </Box>
  );
}

/** A row's status mark, in a box of its own so the row's text starts in one column. */
function statusMark(ctx: ViewContext, status: Status): RenderElement {
  const drawn = vector(ctx, {
    source: statusMarkSvg(status.category),
    width: STATUS_MARK_SIZE,
    height: STATUS_MARK_SIZE,
    alt: status.name,
  });
  if (drawn !== null) return drawn;
  const mark = marker(status.category);
  return <ctx.Text color={ctx.P[mark.color]}>{mark.glyph}</ctx.Text>;
}

/** A work item key in the monospaced face, outside the row's Button: a native button draws its label in its own face. */
export function keyLabel(ctx: ViewContext, key: string): RenderElement {
  return (
    <ctx.ui.Box flexShrink={0}>
      <ctx.Text mono size="footnote" dimColor>
        {key}
      </ctx.Text>
    </ctx.ui.Box>
  );
}

type Vector = { source: string; width: number; height: number; alt: string };

/** A drawing in a box that keeps its size; null where the surface draws no vectors. */
function vector(ctx: ViewContext, drawing: Vector): RenderElement | null {
  const { Svg } = ctx;
  if (Svg === null) return null;
  return (
    <ctx.ui.Box flexShrink={0}>
      <Svg {...drawing} />
    </ctx.ui.Box>
  );
}

/** Em spaces wider than any row: they push a press area's label past the part of it that shows. */
const PRESS_PAD = '\u2003'.repeat(400);

/** How far the press area sits in from the row's edges, in the surface's units. */
const PRESS_INSET = { paddingY: 0.1, paddingLeft: 0.3 } as const;

/** The width of the box the Button is in, against the row's: its label starts past the row's edge. */
const PRESS_WIDTH = '200%';

/** A press: its Button's address, the words that name it, and what it runs. */
type Press = { readonly key: string; readonly label: string; readonly onPress: () => void };

/** The text a press acts on: as it is where `pressArea` covers it, else inside the Button that presses it. */
export function pressableText(ctx: ViewContext, press: Press, text: RenderElement): RenderElement {
  if (ctx.hasPressArea) return text;
  return (
    <ctx.ui.Button key={press.key} plain onPress={press.onPress}>
      {text}
    </ctx.ui.Button>
  );
}

/** Draw it last in a box that sets `overflow="hidden"`: a Button over the whole box, its label pushed out of sight. Null where the surface lays no box over another. */
export function pressArea(ctx: ViewContext, press: Press): RenderElement | null {
  if (!ctx.hasPressArea) return null;
  const { Box, Button } = ctx.ui;
  return (
    <Box
      position="absolute"
      top={0}
      bottom={0}
      left={0}
      right={0}
      overflow="hidden"
      {...PRESS_INSET}
    >
      <Box width={PRESS_WIDTH} flexShrink={0} alignItems="stretch">
        <Button key={press.key} plain onPress={press.onPress}>
          {`${PRESS_PAD}${press.label}`}
        </Button>
      </Box>
    </Box>
  );
}

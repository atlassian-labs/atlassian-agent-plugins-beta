/** The pane's drawings, each a whole SVG document with its light and dark colours written out: a surface draws one isolated from its page. */
import type { Status } from '../store/index';
import { PALETTES } from './palette';

type Category = Status['category'];
type Pair = readonly [light: string, dark: string];

/** Jira's status colours by category: the lozenge's background and text, and the mark's ink. */
const STATUS_COLOR: Record<Category, { background: Pair; text: Pair; mark: Pair }> = {
  new: {
    background: ['#0515240F', '#CECED912'],
    text: ['#505258', '#A9ABAF'],
    mark: ['#6B6E76', '#96999E'],
  },
  indeterminate: {
    background: ['#E9F2FE', '#1C2B42'],
    text: ['#1558BC', '#8FB8F6'],
    mark: ['#1868DB', '#669DF1'],
  },
  done: {
    background: ['#EFFFD6', '#28311B'],
    text: ['#4C6B1F', '#B3DF72'],
    mark: ['#5B7F24', '#94C748'],
  },
};

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const LOZENGE_FONT_SIZE = 11;

/** Upper bounds for glyph advances in the bold system sans-serif stack at `LOZENGE_FONT_SIZE`. */
const CAPITAL_WIDTH: Readonly<Record<string, number>> = {
  A: 8.5,
  B: 8.5,
  C: 8.5,
  D: 8.5,
  E: 8,
  F: 7.5,
  G: 9,
  H: 9,
  I: 4,
  J: 6.5,
  K: 8.5,
  L: 7,
  M: 10,
  N: 9,
  O: 9,
  P: 8.5,
  Q: 9,
  R: 8.5,
  S: 8,
  T: 7.5,
  U: 9,
  V: 8.5,
  W: 11,
  X: 8.5,
  Y: 8.5,
  Z: 8,
  ' ': 4,
};

/** Width given to a glyph the table does not hold: the widest in it. */
const OTHER_GLYPH_WIDTH = 11;

export const LOZENGE_HEIGHT = 16;
const LOZENGE_PADDING = 4;
const LOZENGE_CORNER_RADIUS = 3;
/** Where the label's baseline sits so its capitals are centred in the lozenge's height. */
const LOZENGE_BASELINE = 11.8;

export const STATUS_MARK_SIZE = 14;
const MARK_CENTRE = STATUS_MARK_SIZE / 2;
const MARK_RADIUS = 5;
const MARK_STROKE = 1.5;

/** What a switch shows: off, on, or on and not to be turned off. */
export type SwitchState = 'off' | 'on' | 'locked';

/** The switch's inks: its track by where the thumb rests, and the thumb. */
const SWITCH_COLOR: { on: Pair; off: Pair; thumb: Pair } = {
  on: STATUS_COLOR.done.mark,
  off: STATUS_COLOR.new.mark,
  thumb: ['#FFFFFF', '#1F1F21'],
};

export const SWITCH_WIDTH = 30;
export const SWITCH_HEIGHT = 18;
const SWITCH_MIDDLE = SWITCH_HEIGHT / 2;
const SWITCH_THUMB_RADIUS = 7;
const LOCKED_TRACK_OPACITY = 0.45;
/** A padlock about the thumb's centre: its body, then its shackle. */
const PADLOCK =
  '<rect x="-2.75" y="-0.5" width="5.5" height="4" rx="1" stroke="none"/>' +
  '<path d="M-1.75 -0.5v-1.25a1.75 1.75 0 0 1 3.5 0v1.25" fill="none" stroke-width="1.2"/>';

/** Whether one choice of several is the one picked. */
export type PickState = 'picked' | 'unpicked';

/** The pick mark's inks: its ring while not picked, its disc once picked, and the tick on the disc. */
const PICK_COLOR: { ring: Pair; disc: Pair; tick: Pair } = {
  ring: STATUS_COLOR.new.mark,
  disc: STATUS_COLOR.indeterminate.mark,
  tick: SWITCH_COLOR.thumb,
};

export const PICK_MARK_SIZE = 16;
const PICK_CENTRE = PICK_MARK_SIZE / 2;
const PICK_RING_RADIUS = 6.25;
const PICK_RING_STROKE = 1.5;
const PICK_DISC_RADIUS = 7;
/** A tick about the disc's centre. */
const TICK =
  '<path d="M-3.25 0.25l2.25 2.25 4.25-4.5" fill="none" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>';

/** What a drawn button shows: ready for a press, or busy with the one it was given. */
export type ButtonState = 'ready' | 'busy';

/** The drawn button's inks: its face in the palettes' green, and the label on it. */
const BUTTON_COLOR: { face: Pair; label: Pair } = {
  face: [PALETTES.light.success, PALETTES.dark.success],
  label: SWITCH_COLOR.thumb,
};

const BUTTON_FONT_SIZE = 13;

/** Upper bounds for glyph advances in the semibold system sans-serif stack at `BUTTON_FONT_SIZE`: a width, then the glyphs no wider. */
const BUTTON_GLYPH_WIDTHS: readonly (readonly [width: number, glyphs: string])[] = [
  [4.5, "Iijl .,:'!"],
  [6.5, 'frt-/()'],
  [8.5, 'abcdeghknopqsuvxyz'],
  [10.5, 'ABCDEFGHJKLNOPQRSTUVXYZ0123456789'],
  [13, 'MWmw'],
];

/** Width given to a glyph no row holds: the widest of them. */
const WIDEST_BUTTON_GLYPH = 13;

export const BUTTON_HEIGHT = 28;
const BUTTON_PADDING = 10;
const BUTTON_CORNER_RADIUS = 6;
/** Where the label's baseline sits so its capitals are centred in the button's height. */
const BUTTON_BASELINE = 18.6;
const BUSY_BUTTON_OPACITY = 0.55;

/** The lozenge's width in pixels: its uppercase label and the padding at each end. */
export function lozengeWidth(label: string): number {
  let width = 0;
  for (const glyph of label.toUpperCase()) width += CAPITAL_WIDTH[glyph] ?? OTHER_GLYPH_WIDTH;
  return Math.ceil(width) + LOZENGE_PADDING * 2;
}

/** A status lozenge: the status name in bold capitals on its category's tint. */
export function lozengeSvg(label: string, category: Category): string {
  const { background, text } = STATUS_COLOR[category];
  const width = lozengeWidth(label);
  return svgOf(
    { width, height: LOZENGE_HEIGHT, darkRules: `.b{fill:${background[1]}}.t{fill:${text[1]}}` },
    `<rect width="${width}" height="${LOZENGE_HEIGHT}" rx="${LOZENGE_CORNER_RADIUS}" fill="${background[0]}" class="b"/>` +
      `<text x="${width / 2}" y="${LOZENGE_BASELINE}" text-anchor="middle" font-family="${FONT}" font-size="${LOZENGE_FONT_SIZE}" font-weight="700" fill="${text[0]}" class="t">${escapeXml(label.toUpperCase())}</text>`,
  );
}

/** A row's status mark: a ring not started, half filled in progress, filled when done. */
export function statusMarkSvg(category: Category): string {
  const [light, dark] = STATUS_COLOR[category].mark;
  const circle = `cx="${MARK_CENTRE}" cy="${MARK_CENTRE}" r="${MARK_RADIUS}"`;
  const ring = `<circle ${circle} fill="none" stroke-width="${MARK_STROKE}"/>`;
  // The left half of the ring: from its top, an arc to its bottom, closed down the middle.
  const half = `M${MARK_CENTRE} ${MARK_CENTRE - MARK_RADIUS}a${MARK_RADIUS} ${MARK_RADIUS} 0 0 0 0 ${MARK_RADIUS * 2}z`;
  const inside: Record<Category, string> = {
    new: '',
    indeterminate: `<path d="${half}" stroke="none"/>`,
    done: `<circle ${circle}/>`,
  };
  return svgOf(
    {
      width: STATUS_MARK_SIZE,
      height: STATUS_MARK_SIZE,
      darkRules: `.m{fill:${dark};stroke:${dark}}`,
    },
    `<g fill="${light}" stroke="${light}" class="m">${ring}${inside[category]}</g>`,
  );
}

/** An on/off switch: the thumb at the track's left and the track grey when off, at its right and the track green when on, a padlock on the thumb when locked. */
export function switchSvg(state: SwitchState): string {
  const isOn = state !== 'off';
  const [light, dark] = isOn ? SWITCH_COLOR.on : SWITCH_COLOR.off;
  const [thumbLight, thumbDark] = SWITCH_COLOR.thumb;
  const thumbCentre = isOn ? SWITCH_WIDTH - SWITCH_MIDDLE : SWITCH_MIDDLE;
  const isLocked = state === 'locked';
  return svgOf(
    {
      width: SWITCH_WIDTH,
      height: SWITCH_HEIGHT,
      darkRules: `.r{fill:${dark}}.h{fill:${thumbDark}}.k{fill:${dark};stroke:${dark}}`,
    },
    `<rect width="${SWITCH_WIDTH}" height="${SWITCH_HEIGHT}" rx="${SWITCH_MIDDLE}" fill="${light}" class="r"${isLocked ? ` opacity="${LOCKED_TRACK_OPACITY}"` : ''}/>` +
      `<circle cx="${thumbCentre}" cy="${SWITCH_MIDDLE}" r="${SWITCH_THUMB_RADIUS}" fill="${thumbLight}" class="h"/>` +
      (isLocked
        ? `<g transform="translate(${thumbCentre} ${SWITCH_MIDDLE})" fill="${light}" stroke="${light}" class="k">${PADLOCK}</g>`
        : ''),
  );
}

/** A mark beside one choice of several: an empty ring, or a disc with a tick on it once the choice is picked. */
export function pickMarkSvg(state: PickState): string {
  const size = { width: PICK_MARK_SIZE, height: PICK_MARK_SIZE };
  const centre = `cx="${PICK_CENTRE}" cy="${PICK_CENTRE}"`;
  if (state === 'unpicked') {
    const [light, dark] = PICK_COLOR.ring;
    return svgOf(
      { ...size, darkRules: `.r{stroke:${dark}}` },
      `<circle ${centre} r="${PICK_RING_RADIUS}" fill="none" stroke="${light}" stroke-width="${PICK_RING_STROKE}" class="r"/>`,
    );
  }
  const [discLight, discDark] = PICK_COLOR.disc;
  const [tickLight, tickDark] = PICK_COLOR.tick;
  return svgOf(
    { ...size, darkRules: `.d{fill:${discDark}}.t{stroke:${tickDark}}` },
    `<circle ${centre} r="${PICK_DISC_RADIUS}" fill="${discLight}" class="d"/>` +
      `<g transform="translate(${PICK_CENTRE} ${PICK_CENTRE})" stroke="${tickLight}" class="t">${TICK}</g>`,
  );
}

/** The narrowest the drawn button may be, in pixels: its label and the padding at each end. */
export function buttonWidth(label: string): number {
  let width = 0;
  for (const glyph of label) {
    const row = BUTTON_GLYPH_WIDTHS.find(([, glyphs]) => glyphs.includes(glyph));
    width += row?.[0] ?? WIDEST_BUTTON_GLYPH;
  }
  return Math.ceil(width) + BUTTON_PADDING * 2;
}

/** A button the pane draws where a surface's own takes no colour: its label in the middle of a green face `width` pixels wide, the whole of it faint while busy. */
export function buttonSvg(label: string, width: number, state: ButtonState): string {
  const { face, label: ink } = BUTTON_COLOR;
  return svgOf(
    { width, height: BUTTON_HEIGHT, darkRules: `.f{fill:${face[1]}}.t{fill:${ink[1]}}` },
    `<g${state === 'busy' ? ` opacity="${BUSY_BUTTON_OPACITY}"` : ''}>` +
      `<rect width="${width}" height="${BUTTON_HEIGHT}" rx="${BUTTON_CORNER_RADIUS}" fill="${face[0]}" class="f"/>` +
      `<text x="${width / 2}" y="${BUTTON_BASELINE}" text-anchor="middle" font-family="${FONT}" font-size="${BUTTON_FONT_SIZE}" font-weight="600" fill="${ink[0]}" class="t">${escapeXml(label)}</text>` +
      '</g>',
  );
}

/** One document: `darkRules` holds the rules a dark scheme swaps in, by class. */
function svgOf(
  {
    width,
    height,
    darkRules,
  }: { readonly width: number; readonly height: number; readonly darkRules: string },
  body: string,
): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<style>@media (prefers-color-scheme: dark){${darkRules}}</style>${body}</svg>`
  );
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

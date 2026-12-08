import { atom, read, update } from 'claude-code';
import type { EngineInterface, Timer } from 'claude-code';

import { readEnd } from './scroll';
import { DEFAULT_VIEW, PANE } from './shared';
import type { View } from '../types';

const view = atom({ plugin: 'jira', key: 'view' } as const, DEFAULT_VIEW);
const scroll = atom(
  { plugin: 'jira', key: 'scroll' } as const,
  { view: 'list', offset: 0 } as { view: View; offset: number },
);

/** Whether the surface last drawn on scrolls the pane itself: every one but the terminal. */
let surfaceScrolls = false;

/** Whether the view last drawn stands at or past its end, as its markers were last read. */
let isAtEnd = false;
let endRead: Timer | undefined;

/** Wait from a render to the marker read: the engine does not say when it has drawn the tree. */
const END_READ_MS = 40;

/** How the engine's refusal to scroll to a key it has not drawn begins. */
const NOT_DRAWN = 'no element';

/**
 * Call at each render, before the view is drawn. On the terminal the pane's tree is as tall as its
 * window, so the engine has nothing to scroll and the end markers are read once the tree is drawn.
 * Elsewhere the tree is as tall as its content and the surface scrolls it.
 */
export function watchForEnd($: EngineInterface, surface: string): void {
  surfaceScrolls = surface !== 'terminal';
  if (surfaceScrolls) return;
  // The markers answer for the tree last drawn, so the read assumes this render's is drawn within END_READ_MS.
  endRead?.cancel();
  endRead = $.clock.after(END_READ_MS, () => void settleEnd($));
}

/**
 * Moves the body by `by` rows on the terminal, where the wheel and the scroll keys arrive here, and
 * no further down once the markers have said it is at its end. Not for a scroll of the plugin's
 * own: that is a marker being asked about.
 */
export async function scrollBody($: EngineInterface, by: number): Promise<void> {
  if (surfaceScrolls) return;
  if (by > 0 && isAtEnd) return;
  if (by < 0) isAtEnd = false;
  const current = await read($, view);
  await update($, scroll, (held) => ({
    view: current,
    offset: Math.max(0, (held.view === current ? held.offset : 0) + by),
  }));
}

async function settleEnd($: EngineInterface) {
  const reading = await readEnd((key) => isDrawn($, key));
  if (reading === null) return;
  isAtEnd = reading.isAtEnd;
  if (reading.rowsPast === 0) return;
  const current = await read($, view);
  const held = await read($, scroll);
  if (held.view !== current || held.offset === 0) return;
  // The redraw this causes reads the markers again, so a view further past than the step settles in a few.
  await update($, scroll, () => ({
    view: current,
    offset: Math.max(0, held.offset - reading.rowsPast),
  }));
}

/** Asks by a scroll to `key`, which the engine refuses for an element above the pane's top; null where it refused for another reason or threw. */
async function isDrawn($: EngineInterface, key: string): Promise<boolean | null> {
  try {
    const answer = await $.ui.scroll({ to: { key }, in: PANE });
    if (answer.deny === undefined) return true;
    return answer.deny.startsWith(NOT_DRAWN) ? false : null;
  } catch {
    return null;
  }
}

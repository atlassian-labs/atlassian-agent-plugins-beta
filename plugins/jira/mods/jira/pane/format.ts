import { type Status } from '../store/index';
import { isDone } from '../recent-work/index';
import type { Assignee, Row } from '../types';

type Marker = { glyph: string; color: 'subtle' | 'warning' | 'success' };
const MARKER: Record<Status['category'], Marker> = {
  new: { glyph: '○', color: 'subtle' },
  indeterminate: { glyph: '◐', color: 'warning' },
  done: { glyph: '●', color: 'success' },
};

export function marker(category: Status['category']): Marker {
  return MARKER[category];
}

/** The rows a list draws: every one, or those not done where Done rows are hidden. */
export function listed<T extends Pick<Row, 'status'>>(
  rows: readonly T[],
  hideDone: boolean,
): readonly T[] {
  return hideDone ? rows.filter((row) => !isDone(row)) : rows;
}

/** The rows a list tab draws: the archived ones only where asked for, the done ones unless hidden. */
export function shownRows<T extends Pick<Row, 'status'> & { isArchived: boolean }>(
  rows: readonly T[],
  { showArchived, hideDone }: { readonly showArchived: boolean; readonly hideDone: boolean },
): readonly T[] {
  return listed(
    rows.filter((row) => showArchived || !row.isArchived),
    hideDone,
  );
}

/** Columns the terminal's `[ ` and ` ]` add to a Button's label. */
const BUTTON_CHROME = 4;

/** Rows a wrapping row of Buttons takes at `width`, with one column between two. */
export function buttonRows(labels: readonly string[], width: number): number {
  let rows = 1;
  let used = 0;
  for (const label of labels) {
    const need = label.length + BUTTON_CHROME;
    if (used > 0 && used + 1 + need > width) {
      rows += 1;
      used = need;
    } else {
      used += (used > 0 ? 1 : 0) + need;
    }
  }
  return rows;
}

/** Columns a row's assignee is cut to. */
export const ASSIGNEE_WIDTH = 14;

/** Who has the row's item: `you`, the assignee's name cut to the assignee column, or `unassigned`. */
export function assigneeLabel(assignee: Assignee): string {
  if (assignee.is === 'me') return 'you';
  if (assignee.is === 'none') return 'unassigned';
  return fit(assignee.name, ASSIGNEE_WIDTH);
}

export function fit(text: string, width: number): string {
  if (width <= 0) return '';
  if (text.length <= width) return text;
  return width <= 3 ? text.slice(0, width) : `${text.slice(0, width - 3)}...`;
}

/** The last two parts of a repository's remote or path, without a `.git` ending. */
export function shortCodebase(id: string): string {
  return id
    .replace(/\.git$/, '')
    .split(/[/:]/)
    .filter((part) => part !== '')
    .slice(-2)
    .join('/');
}

/** The mark of an item an unfinished one blocks. */
export const BLOCKED_GLYPH = '⊘';

/** True when a blocker of the child inside the epic is not yet done. */
export function isBlocked(
  child: { blockedBy?: readonly string[] },
  byKey: ReadonlyMap<string, Pick<Row, 'status'>>,
): boolean {
  return (child.blockedBy ?? []).some((key) => {
    const blocker = byKey.get(key);
    return blocker !== undefined && !isDone(blocker);
  });
}

export function archiveLabel(isArchived: boolean): string {
  return isArchived ? 'Unarchive' : 'Archive';
}

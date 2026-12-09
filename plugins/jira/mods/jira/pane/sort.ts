/**
 * The order the Epics and Recent work lists draw their rows in: one of two
 * dates, newest first. Pure over the rows each list holds, so no row is read at draw time.
 */
import type { Row, SortBy } from '../types';

/** The sorts, in the order drawn and cycled; the date each names is the Select's own text. */
export const SORT_OPTIONS: readonly { value: SortBy; label: string }[] = [
  { value: 'updated', label: 'Updated' },
  { value: 'viewed', label: 'Viewed' },
];

/** Drawn before the Select's value, off the terminal, where the host has room for it. */
export const SORT_SELECT_LABEL = 'Sort';

/**
 * What the Sort control takes along the footer row, as a label `buttonRows` can measure beside
 * the buttons it shares that row with. The widest option, not the one chosen, so the rows the
 * footer is given never change with a pick.
 *
 * The four controls beside it already take 70 columns of a pane that is often 86, so the button
 * carries no `Sort:` of its own: the arrow says newest first, and `s` is on it. At 13 columns the
 * five share one row from 84 up, where `Sort: updated` needed 88 and wrapped.
 */
export const SORT_FOOTPRINT = SORT_OPTIONS.map((option) => sortLabel(option.value)).reduce(
  (widest, label) => (label.length > widest.length ? label : widest),
);

/** The order a list has until one is picked. */
export const DEFAULT_SORT: SortBy = 'viewed';

export function isSortBy(value: unknown): value is SortBy {
  return SORT_OPTIONS.some((option) => option.value === value);
}

/**
 * The terminal button's text for `by`: the arrow for newest first, then the date under the name the
 * Select gives it off the terminal, capital and all.
 *
 * The footer's other values are lowercase because a capitalised label sits in front of each, as
 * `Filter: all repos`. This button carries no label, so its value is the first word on the button
 * and takes a label's capital; lowercase there reads as a word that lost its start.
 */
export function sortLabel(by: SortBy): string {
  return `↓ ${sortName(by)}`;
}

/** The name the Select gives the date `by` sorts on. */
export function sortName(by: SortBy): string {
  return SORT_OPTIONS.find((option) => option.value === by)?.label ?? by;
}

/**
 * The sort one press past `by`, wrapping at the end: what the terminal's Sort button steps to.
 *
 * The terminal draws no layer over the pane, so an open Select's options are rows in the flow;
 * `frame` sizes the pane to a fixed height and the body is its only flexible box, so the body pays
 * for those rows and the row window jumps as the picker opens and closes. A button holds one row
 * at every moment, and cycles as the Filter, Archived and Done buttons beside it do. Off the
 * terminal the host draws the Select over the pane, with no row of the list's spent, so that
 * surface keeps the picker.
 */
export function nextSort(by: SortBy): SortBy {
  const at = SORT_OPTIONS.findIndex((option) => option.value === by);
  return SORT_OPTIONS[(at + 1) % SORT_OPTIONS.length]?.value ?? DEFAULT_SORT;
}

/** The fields a row sorts on: Jira's `updated`, and when a session last touched the item. */
export type SortableRow = Pick<Row, 'updatedAt' | 'touchedAt'>;

/** The date `row` sorts on under `by`, or `undefined` where no session has touched it. */
export function sortDate(row: SortableRow, by: SortBy): string | undefined {
  return by === 'updated' ? row.updatedAt : row.touchedAt;
}

/**
 * `rows` newest first by `by`. A row whose date is absent or unparseable
 * sorts after every row that has one: `Date` of garbage is `NaN`, which no
 * comparison answers true to, so it would otherwise sort first. Equal dates
 * and the dateless tail keep the order they came in, since `sort` is stable.
 */
export function sortRows<T extends SortableRow>(rows: readonly T[], by: SortBy): T[] {
  return [...rows].sort((a, b) => compareNewestFirst(sortDate(a, by), sortDate(b, by)));
}

/** The time `time` names, or `undefined` where it names none. */
function at(time: string | undefined): number | undefined {
  if (time === undefined) return undefined;
  const parsed = new Date(time).getTime();
  return Number.isNaN(parsed) ? undefined : parsed;
}

function compareNewestFirst(a: string | undefined, b: string | undefined): number {
  const left = at(a);
  const right = at(b);
  if (left === undefined && right === undefined) return 0;
  if (left === undefined) return 1;
  if (right === undefined) return -1;
  return right - left;
}

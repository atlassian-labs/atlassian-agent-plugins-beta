import { age } from '../age';
import type { FullItem, ItemChildren, ItemComment } from '../../types';
import { doneCount } from '../../recent-work/index';

/** What a comment with no text draws in its body's place. */
export const EMPTY_COMMENT = '(empty)';

/** The facts an item may or may not carry, a name and a value each, only where it does. */
export function optionalFacts(item: FullItem): [name: string, value: string][] {
  const names = (named: readonly { name: string }[]) => named.map(({ name }) => name).join(', ');
  const facts: [string, string][] = [];
  if (item.labels.length > 0) facts.push(['Labels', item.labels.join(', ')]);
  if (item.components.length > 0) facts.push(['Components', names(item.components)]);
  if (item.fixVersions.length > 0) facts.push(['Fix versions', names(item.fixVersions)]);
  if (item.dueDate !== undefined) facts.push(['Due', item.dueDate]);
  return facts;
}

export const CHILDREN_HEADING = 'Child work items';

/** The work types of the children listed and how many are done, or why none is listed. */
export function childrenFacts({ rows, read }: ItemChildren): string {
  if (rows.length > 0) {
    const types = [...new Set(rows.map((row) => row.type.name))].join(', ');
    return `${types} · ${doneCount(rows)} of ${rows.length} done`;
  }
  if (read.kind === 'running') return 'reading from Jira...';
  return read.kind === 'idle' ? 'none in Jira' : 'none stored';
}

/** How many comments the item has, and how many of them the read carried. */
export function commentsLabel(total: number, held: number): string {
  if (held === 0 && total > 0) return `Comments (${total}, not stored: Refresh to read them)`;
  return held < total ? `Comments (latest ${held} of ${total})` : `Comments (${total})`;
}

/** Who wrote a comment, and how long ago. */
export function commentByline(comment: ItemComment, now: number): string {
  return `${comment.author?.displayName ?? 'unknown'} · ${age(comment.createdAt, now)} ago`;
}

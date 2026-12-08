/** What the Graph tab and an epic's blocking order both say of the links they draw. */

export const NO_CHILDREN_NOTE = 'No children recorded. Refresh to read them from Jira.';

export const NO_LINKS_NOTE =
  'No Blocks links among the children, so they are listed rather than ordered.';

export const CYCLE_NOTE = 'The links contain a cycle; one edge per cycle is hidden.';

export function unknownLinksNote(unknown: number, total: number): string {
  return `The links of ${unknown} of ${total} are not known. Refresh the epic to read them.`;
}

import type { Status } from './status.js';

/** A move the workflow offers from an item's status. Its name is its own, not the status it leads to. */
export interface Transition {
  id: string;
  name: string;
  to: { name: string; category: Status['category'] };
}

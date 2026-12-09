import type { Named } from './named.js';

/** A kind of link between two work items, as the site configures it. */
export interface LinkType extends Named {
  /** How the link reads on the item it points to, such as "is blocked by". */
  inward: string;
  /** How the link reads on the item it starts at, such as "blocks". */
  outward: string;
}

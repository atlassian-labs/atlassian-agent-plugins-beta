import type { RenderElement } from 'claude-code';

import type { ItemChildren, ItemComment, ShownItem } from '../../types';

/** What the Item tab draws of the item asked for, on every surface. */
export type ItemShown = {
  key: string;
  /** The item, where a read or the store has answered with one. */
  item: ShownItem | undefined;
  /** What to say of the read, drawn under the title. */
  notices: readonly RenderElement[];
  /** When the item was read, or that it is being read. */
  stamp: string;
  /** Undefined for an item above epic level that Claude is not working on, while no press waits to be cancelled. */
  workOn: { label: string; isBusy: boolean; onPress: () => void } | undefined;
  refresh: { label: string; isReading: boolean; onPress: () => void };
  comments: { held: readonly ItemComment[]; isOpen: boolean; onToggle: () => void };
  /** Back's press, and the words that name where it returns to. */
  back: { label: string; onPress: () => void };
  /** The children listed under the item; undefined where the list is none, or another item's. */
  children: ItemChildren | undefined;
  /** The key of the listed epic the item is or belongs to; undefined where it is in none. */
  epicKey: string | undefined;
  now: number;
};

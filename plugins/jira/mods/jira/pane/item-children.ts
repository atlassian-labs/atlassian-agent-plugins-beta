import { atom, read, update } from 'claude-code';
import type { EngineInterface } from 'claude-code';

import { messageOf } from '../message';
import {
  isSameReference,
  reportStoreFailure,
  sessionWorkItemStore,
  type WorkItemReference,
  type WorkItemStore,
} from '../store/index';
import type { ItemChild, ItemChildren, WorkType } from '../types';
import { isAboveEpic } from '../recent-work/index';
import { NO_ITEM } from './shared';
import { sortRows } from './sort';

const itemView = atom({ plugin: 'jira', key: 'item' } as const, NO_ITEM);
const itemChildren = atom(
  { plugin: 'jira', key: 'itemChildren' } as const,
  null as ItemChildren | null,
);

/** Reads the children of an item above epic level from Jira and lists them page by page, over the ones already listed for it; drops the list of an item no longer above it. */
export async function listItemChildren(
  $: EngineInterface,
  item: WorkItemReference & { readonly type: WorkType },
): Promise<void> {
  const parent = { siteUrl: item.siteUrl, key: item.key };
  if (!isAboveEpic(item.type)) {
    await update($, itemChildren, (held) => (listedUnder(parent, held) === null ? held : null));
    return;
  }
  // A later selection owns the Item tab by now.
  if (!isSameReference((await read($, itemView)).reference, parent)) return;
  await update($, itemChildren, (held): ItemChildren => ({
    parent,
    rows: listedUnder(parent, held) ?? [],
    read: { kind: 'running' },
  }));
  try {
    const store = await sessionWorkItemStore($);
    const result = await store.refreshChildren(parent, async () => {
      const stored = await readItemChildren(store, parent);
      await relist($, parent, () => ({ rows: stored, read: { kind: 'running' } }));
    });
    if (result.kind === 'unavailable') reportStoreFailure($, result.message);
    const rows = await readItemChildren(store, parent);
    await relist($, parent, () => ({
      rows,
      read:
        result.kind === 'unavailable'
          ? { kind: 'failed', message: result.message }
          : { kind: 'idle' },
    }));
  } catch (error) {
    const message = messageOf(error);
    reportStoreFailure($, message);
    await relist($, parent, (listed) => ({ rows: listed, read: { kind: 'failed', message } }));
  }
}

/** The rows the list holds for the parent; null where it holds none, or another item's. */
function listedUnder(parent: WorkItemReference, held: ItemChildren | null): ItemChild[] | null {
  return held !== null && isSameReference(held.parent, parent) ? held.rows : null;
}

/** Writes the parent's list again, whatever item is on show; leaves a list another item has taken as it is. */
async function relist(
  $: EngineInterface,
  parent: WorkItemReference,
  next: (listed: ItemChild[]) => Pick<ItemChildren, 'rows' | 'read'>,
): Promise<void> {
  await update($, itemChildren, (held) => {
    const listed = listedUnder(parent, held);
    return listed === null ? held : { parent, ...next(listed) };
  });
}

/** The stored children of an item, in any project on its site, last updated first. Never calls Jira. */
async function readItemChildren(
  store: Pick<WorkItemStore, 'listChildren'>,
  parent: WorkItemReference,
): Promise<ItemChild[]> {
  const children = Object.entries(await store.listChildren(parent)).map(
    ([key, { summary, type, status, updatedAt }]): ItemChild => ({
      siteUrl: parent.siteUrl,
      key,
      summary,
      type,
      status,
      updatedAt,
    }),
  );
  return sortRows(children, 'updated');
}

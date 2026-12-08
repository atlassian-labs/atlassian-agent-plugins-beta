import type { EngineInterface } from 'claude-code';

import { isRecord, isSameReference } from '../store/index';
import type { Archived } from '../types';

/** The store key the work items archived on a list tab are kept under. */
const ARCHIVED_KEY = 'archived';

export async function readArchived($: EngineInterface): Promise<Archived[]> {
  const stored = await $.store.get(ARCHIVED_KEY);
  return Array.isArray(stored) ? stored.filter(isArchivedEntry) : [];
}

export async function setArchived(
  $: EngineInterface,
  entry: Archived,
  { isArchived }: { readonly isArchived: boolean },
): Promise<void> {
  const others = (await readArchived($)).filter((held) => !isSameEntry(held, entry));
  const { list, siteUrl, key } = entry;
  await $.store.set(ARCHIVED_KEY, isArchived ? [...others, { list, siteUrl, key }] : others);
}

export function isSameEntry(held: Archived, entry: Archived): boolean {
  return held.list === entry.list && isSameReference(held, entry);
}

function isArchivedEntry(value: unknown): value is Archived {
  if (!isRecord(value)) return false;
  const { list, siteUrl, key } = value;
  const isList = list === 'epics' || list === 'recent';
  return isList && typeof siteUrl === 'string' && typeof key === 'string';
}

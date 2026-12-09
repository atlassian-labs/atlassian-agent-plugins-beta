import {
  filterIndexEntries,
  isBlocker,
  type ProjectIndex,
  splitKey,
  type StoredWorkItem,
  type WorkItemIndexEntry,
  type WorkItemLink,
  type WorkItemReference,
  type WorkItemStore,
} from '../store/index';
import { isSameEntry } from './archived';
import { referenceId } from './reference';
import type {
  Archived,
  Assignee,
  ChildRow,
  EpicRow,
  RecentGroup,
  RecentRow,
  Row,
  Touch,
  WorkType,
} from '../types';

type ListingStore = Pick<WorkItemStore, 'find' | 'listProject'>;

interface ListingRequest {
  /** Newest first, one per work item. */
  touches: readonly Touch[];
  archived: readonly Archived[];
  /** The signed-in account; undefined where it could not be read. */
  accountId: string | undefined;
}

export interface Listing {
  epics: EpicRow[];
  recent: RecentGroup[];
}

/** Items the Recent work tab lists. */
export const RECENT_LIMIT = 50;
const EPIC_LEVEL = 1;
/** A sub-task sits two parents below its epic. */
const LEVELS_BELOW_EPIC = 2;

/** Both lists for the items touched: the recent ones through `find`, the epics and their children through `listProject`. */
export async function readListing(store: ListingStore, request: ListingRequest): Promise<Listing> {
  const [recent, epics] = await Promise.all([
    readRecentRows(store, request, { subtasks: 'read' }),
    readEpicRows(store, request),
  ]);
  return { epics, recent: groupedByProject(recent) };
}

/** The epic with the sub-tasks of each child that is stored in full. */
export async function readEpicDetail(
  store: Pick<WorkItemStore, 'find'>,
  epic: EpicRow,
  accountId: string | undefined,
): Promise<EpicRow> {
  const children = await Promise.all(
    epic.children.map(async (child): Promise<ChildRow> => {
      const item = child.detail === 'full' ? await store.find(child) : undefined;
      if (item?.detail !== 'full') return child;
      return { ...child, subtasks: await subtaskRows(store, item.subtasks, accountId) };
    }),
  );
  return { ...epic, children };
}

/** The Recent work tab's rows, in the order of their touches; `skip` leaves each row's sub-tasks unread. */
export async function readRecentRows(
  store: Pick<WorkItemStore, 'find'>,
  { touches, archived, accountId }: ListingRequest,
  { subtasks }: { subtasks: 'read' | 'skip' },
): Promise<RecentRow[]> {
  const rows = await Promise.all(
    touches.slice(0, RECENT_LIMIT).map(async (touch): Promise<RecentRow | undefined> => {
      const item = await store.find(touch);
      if (item === undefined) return undefined;
      return {
        ...rowOf(listedItem(item), { accountId, touchedAt: touch.touchedAt }),
        subtasks:
          subtasks === 'read' && item.detail === 'full'
            ? await subtaskRows(store, item.subtasks, accountId)
            : undefined,
        isArchived: isArchivedOn('recent', item, archived),
      };
    }),
  );
  return rows.flatMap((row) => row ?? []);
}

/** The Epics tab's rows, in the order of their touches: each epic a touched item is or sits under, with the children stored for it. */
export async function readEpicRows(
  store: ListingStore,
  { touches, archived, accountId }: ListingRequest,
): Promise<EpicRow[]> {
  const indexes = createIndexes(store);
  const epics = new Map<string, WorkItemReference>();
  for (const touch of touches) {
    const epic = await epicOf(indexes, touch);
    if (epic !== undefined) epics.set(referenceId(epic), epic);
  }
  const touchedAt = new Map(touches.map((touch) => [referenceId(touch), touch.touchedAt]));
  const rows = await Promise.all(
    [...epics.values()].map(async (epic): Promise<EpicRow | undefined> => {
      const entry = await indexes.entryOf(epic);
      if (entry === undefined) return undefined;
      const children = (await indexes.childrenOf(epic)).map((child): ChildRow => ({
        ...rowOf(child, { accountId, touchedAt: touchedAt.get(referenceId(child)) }),
        detail: child.detail,
        blockedBy: child.links === undefined ? undefined : blockersOf(child.links),
      }));
      const times = [touchedAt.get(referenceId(epic)), ...children.map((child) => child.touchedAt)];
      return {
        ...rowOf(listedEntry(epic, entry), { accountId, touchedAt: latestOf(times) }),
        children,
        isArchived: isArchivedOn('epics', epic, archived),
      };
    }),
  );
  return rows.flatMap((row) => row ?? []);
}

export function isAboveEpic(type: WorkType): boolean {
  return type.hierarchyLevel > EPIC_LEVEL;
}

/** The epic a touched item belongs under: itself, its parent, or its parent's parent. */
async function epicOf(
  indexes: Indexes,
  reference: WorkItemReference,
): Promise<WorkItemReference | undefined> {
  let current: WorkItemReference | undefined = reference;
  for (let level = 0; level <= LEVELS_BELOW_EPIC && current !== undefined; level += 1) {
    const entry = await indexes.entryOf(current);
    if (entry === undefined || isAboveEpic(entry.type)) return undefined;
    if (entry.type.hierarchyLevel === EPIC_LEVEL) return current;
    current = entry.parent;
  }
  return undefined;
}

/** What a row draws of a work item, from its file or from its project's index. */
type Listed = WorkItemReference &
  Pick<WorkItemIndexEntry, 'summary' | 'type' | 'status' | 'updatedAt' | 'assignee'>;

type ListedChild = Listed & Pick<WorkItemIndexEntry, 'detail' | 'links'>;

interface Indexes {
  entryOf(reference: WorkItemReference): Promise<WorkItemIndexEntry | undefined>;
  /** The parent's children in the indexes read so far. */
  childrenOf(parent: WorkItemReference): Promise<ListedChild[]>;
}

/** Reads each project's index once, the first time one of its items is asked for. */
function createIndexes(store: ListingStore): Indexes {
  const reads = new Map<string, Promise<{ siteUrl: string; index: ProjectIndex }>>();
  const indexOf = (siteUrl: string, projectKey: string) => {
    const id = `${siteUrl} ${projectKey}`;
    const read =
      reads.get(id) ?? store.listProject(siteUrl, projectKey).then((index) => ({ siteUrl, index }));
    reads.set(id, read);
    return read;
  };
  return {
    async entryOf(reference) {
      const { index } = await indexOf(reference.siteUrl, splitKey(reference.key).projectKey);
      return index.entries[reference.key];
    },
    async childrenOf(parent) {
      const onSite = (await Promise.all(reads.values())).filter(
        ({ siteUrl }) => siteUrl === parent.siteUrl,
      );
      return onSite.flatMap(({ index }) =>
        Object.entries(filterIndexEntries(index.entries, { parent })).map(([key, entry]) => ({
          ...listedEntry({ siteUrl: parent.siteUrl, key }, entry),
          detail: entry.detail,
          links: entry.links,
        })),
      );
    },
  };
}

async function subtaskRows(
  store: Pick<WorkItemStore, 'find'>,
  subtasks: readonly WorkItemReference[],
  accountId: string | undefined,
): Promise<Row[]> {
  const items = await Promise.all(subtasks.map((subtask) => store.find(subtask)));
  return items.flatMap((item) =>
    item === undefined ? [] : [rowOf(listedItem(item), { accountId, touchedAt: undefined })],
  );
}

function rowOf(
  listed: Listed,
  { accountId, touchedAt }: { accountId: string | undefined; touchedAt: string | undefined },
): Row {
  const { siteUrl, key, summary, type, status, updatedAt, assignee } = listed;
  const row: Row = {
    siteUrl,
    key,
    summary,
    type,
    status,
    updatedAt,
    assignee: assigneeOf(assignee, accountId),
  };
  return touchedAt === undefined ? row : { ...row, touchedAt };
}

function assigneeOf(assignee: Listed['assignee'], accountId: string | undefined): Assignee {
  if (assignee === undefined) return { is: 'none' };
  return { is: assignee.accountId === accountId ? 'me' : 'other', name: assignee.displayName };
}

function listedItem(item: StoredWorkItem): Listed {
  const { siteUrl, key, summary, type, status, updatedAt } = item;
  return {
    siteUrl,
    key,
    summary,
    type,
    status,
    updatedAt,
    assignee: item.assignee,
  };
}

function listedEntry({ siteUrl, key }: WorkItemReference, entry: WorkItemIndexEntry): Listed {
  const { summary, type, status, updatedAt, assignee } = entry;
  return { siteUrl, key, summary, type, status, updatedAt, assignee };
}

function blockersOf(links: readonly WorkItemLink[]): string[] {
  return links.filter(isBlocker).map((link) => link.item.key);
}

function isArchivedOn(
  list: Archived['list'],
  { siteUrl, key }: WorkItemReference,
  archived: readonly Archived[],
): boolean {
  return archived.some((held) => isSameEntry(held, { list, siteUrl, key }));
}

export function latestOf(times: readonly (string | undefined)[]): string | undefined {
  return times
    .flatMap((time) => time ?? [])
    .sort()
    .at(-1);
}

/** Each project's rows together, in the order its first row came. */
function groupedByProject(rows: readonly RecentRow[]): RecentGroup[] {
  const groups = new Map<string, RecentGroup>();
  for (const row of rows) {
    const { projectKey } = splitKey(row.key);
    const id = `${row.siteUrl} ${projectKey}`;
    const held = groups.get(id);
    groups.set(id, { siteUrl: row.siteUrl, projectKey, items: [...(held?.items ?? []), row] });
  }
  return [...groups.values()];
}

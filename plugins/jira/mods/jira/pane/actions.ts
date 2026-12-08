import { atom, read, update } from 'claude-code';
import type { EngineInterface } from 'claude-code';

import {
  reportAnalytics,
  reportViewResult,
  runPaneAction,
  type ActionOutcome,
  type PaneOpenSource,
  type PaneTab,
} from '../analytics/index';
import {
  isSameReference,
  sessionFeatureGate,
  sessionWorkItemStore,
  reportStoreFailure,
  type SyncResult,
  type WorkItemReference,
  type WorkItemStore,
} from '../store/index';
import { firstLine, messageOf } from '../message';
import { DEFAULT_THEME, otherTheme } from './palette';
import {
  DEFAULT_VIEW,
  GUIDE_SEEN_KEY,
  FOOTER_CONTROLS,
  HIDE_DONE_KEY,
  PANE,
  SETTING_DEFAULTS,
  SHOW_ARCHIVED_DEFAULT,
  SORT_KEYS,
  TAB_KEY,
  THEME_KEY,
  footerKey,
} from './shared';
import { DEFAULT_SORT, nextSort } from './sort';
import type {
  Archived,
  EpicRow,
  Filter,
  ListNotice,
  RecentGroup,
  SortBy,
  SettingName,
  Theme,
  View,
} from '../types';
import { loadSetupTab } from './setup-tab';
import {
  currentCodebase,
  latestOf,
  type Listing,
  readArchived,
  readEpicDetail,
  readListing,
  readTouches,
  setArchived,
  touchesInScope,
} from '../recent-work/index';

const epics = atom({ plugin: 'jira', key: 'epics' } as const, [] as EpicRow[]);
const codebase = atom({ plugin: 'jira', key: 'codebase' } as const, '');
const filter = atom({ plugin: 'jira', key: 'filter' } as const, 'codebase' as Filter);
const view = atom({ plugin: 'jira', key: 'view' } as const, DEFAULT_VIEW);
const recent = atom({ plugin: 'jira', key: 'recent' } as const, [] as RecentGroup[]);
const tabPicked = atom({ plugin: 'jira', key: 'tabPicked' } as const, false);
const showArchived = atom({ plugin: 'jira', key: 'showArchived' } as const, SHOW_ARCHIVED_DEFAULT);
const hideDone = atom({ plugin: 'jira', key: 'hideDone' } as const, false);
const epicSort = atom({ plugin: 'jira', key: 'epicSort' } as const, DEFAULT_SORT as SortBy);
const recentSort = atom({ plugin: 'jira', key: 'recentSort' } as const, DEFAULT_SORT as SortBy);
const ring = atom({ plugin: 'jira', key: 'ring' } as const, null as string | null);
const rowsEpoch = atom({ plugin: 'jira', key: 'rowsEpoch' } as const, 0);
/** How long the list shows what an Archive or Unarchive did. */
const NOTICE_SHOWN_MS = 5000;
const listNotice = atom({ plugin: 'jira', key: 'listNotice' } as const, null as ListNotice | null);
const theme = atom({ plugin: 'jira', key: 'theme' } as const, DEFAULT_THEME as Theme);
const showEpicsTab = atom(
  { plugin: 'jira', key: 'showEpicsTab' } as const,
  SETTING_DEFAULTS.showEpicsTab,
);
const showRecentWorkTab = atom(
  { plugin: 'jira', key: 'showRecentWorkTab' } as const,
  SETTING_DEFAULTS.showRecentWorkTab,
);
const isEarlyAccess = atom({ plugin: 'jira', key: 'isEarlyAccess' } as const, false);
const isLoading = atom({ plugin: 'jira', key: 'isLoading' } as const, false);
const busyKey = atom({ plugin: 'jira', key: 'busyKey' } as const, null as string | null);
const lastError = atom({ plugin: 'jira', key: 'lastError' } as const, null as string | null);
const lastListedAt = atom({ plugin: 'jira', key: 'lastListedAt' } as const, null as string | null);
const graphEpic = atom({ plugin: 'jira', key: 'graphEpic' } as const, null as string | null);
const selected = atom({ plugin: 'jira', key: 'selected' } as const, null as string | null);
const expanded = atom({ plugin: 'jira', key: 'expanded' } as const, null as string | null);

/** Reads both lists from the work item store, for the items touched in the repositories the filter names. Never calls Jira once the signed-in account is stored. */
export async function refreshList($: EngineInterface): Promise<void> {
  await update($, isLoading, () => true);
  try {
    const store = await sessionWorkItemStore($);
    const repository = await currentCodebase($);
    const scope = (await read($, filter)) === 'all' ? null : repository;
    const accountId = await currentAccountId($, store);
    const listing = await readListing(store, {
      touches: touchesInScope(await readTouches($), scope),
      archived: await readArchived($),
      accountId,
    });
    const expandedKey = await read($, expanded);
    const epicRows = await Promise.all(
      listing.epics.map((epic) =>
        epic.key === expandedKey ? readEpicDetail(store, epic, accountId) : epic,
      ),
    );
    await update($, epics, () => epicRows);
    await update($, recent, () => listing.recent);
    await update($, codebase, () => repository);
    await update($, lastListedAt, () => new Date().toISOString());
    await update($, lastError, () => null);
    await pickFirstTab($, listing);
  } catch (error) {
    await update($, lastError, () => firstLine(messageOf(error)));
  } finally {
    await update($, isLoading, () => false);
  }
  // Not waited on: on a view with no footer the key is never drawn, and the focus takes seconds to answer `{ deny }`.
  void keepRing($);
}

/** Reads both lists again, failed where the read was. */
export function pressRelist($: EngineInterface): Promise<void> {
  return runPaneAction($, 'listRefreshed', () => refreshListOutcome($));
}

/** The press that lists the items of this repository or of all of them. */
export function selectFilter($: EngineInterface, scope: Filter): Promise<void> {
  return runPaneAction($, 'filterChanged', async () => {
    await update($, filter, () => scope);
    return refreshListOutcome($);
  });
}

/** The terminal's press that lists the other of the two scopes. */
export async function toggleFilter($: EngineInterface): Promise<void> {
  await selectFilter($, (await read($, filter)) === 'all' ? 'codebase' : 'all');
}

async function refreshListOutcome($: EngineInterface): Promise<ActionOutcome> {
  await refreshList($);
  return (await read($, lastError)) === null ? 'done' : 'failed';
}

/** Undefined where the account could not be read: the lists then mark no row as the user's. */
async function currentAccountId(
  $: EngineInterface,
  store: Pick<WorkItemStore, 'currentUser'>,
): Promise<string | undefined> {
  try {
    return (await store.currentUser()).accountId;
  } catch (error) {
    reportStoreFailure($, messageOf(error));
    return undefined;
  }
}

/** A first-ever open starts on the list tab holding the latest touch, once. */
async function pickFirstTab($: EngineInterface, listing: Listing): Promise<void> {
  if (await read($, tabPicked)) return;
  const epicTouch = latestOf(listing.epics.map((epic) => epic.touchedAt));
  const recentTouch = latestOf(
    listing.recent.flatMap((group) => group.items.map((item) => item.touchedAt)),
  );
  if (epicTouch === undefined && recentTouch === undefined) return;
  await update($, tabPicked, () => true);
  const epicsShown = await read($, showEpicsTab);
  const recentShown = await read($, showRecentWorkTab);
  const epicsNewest =
    epicTouch !== undefined && (recentTouch === undefined || epicTouch >= recentTouch);
  await update($, view, () => (epicsShown && (epicsNewest || !recentShown) ? 'list' : 'recent'));
}

/** Reads the sub-tasks of the epic's children stored in full, for the expanded epic. */
export async function detailEpic($: EngineInterface, key: string): Promise<void> {
  const epic = (await read($, epics)).find((row) => row.key === key);
  if (epic === undefined) return;
  try {
    const store = await sessionWorkItemStore($);
    const detailed = await readEpicDetail(store, epic, await currentAccountId($, store));
    await update($, epics, (rows) =>
      rows.map((row) => (isSameReference(row, detailed) ? detailed : row)),
    );
  } catch (error) {
    await update($, lastError, () => firstLine(messageOf(error)));
  }
}

/** Reads the item and its children from Jira as summaries, re-listing as each page is stored and once more at the end. The only list action that reaches Jira. */
export async function refreshWorkItem(
  $: EngineInterface,
  reference: WorkItemReference,
): Promise<void> {
  const { key } = reference;
  await runPaneAction($, 'itemRefreshed', async () => {
    await update($, busyKey, () => key);
    try {
      const result = await refreshThroughStore($, reference);
      if (result.kind === 'unavailable') {
        reportStoreFailure($, result.message);
        $.ui.toast(`Refresh of ${key} failed: ${firstLine(result.message)}`);
        return 'failed';
      }
      reportViewResult($, 'epicChildren', { siteUrl: reference.siteUrl });
      $.ui.toast(`Refreshed ${key}`);
    } finally {
      await update($, busyKey, () => null);
    }
  });
  await refreshList($);
}

async function refreshThroughStore(
  $: EngineInterface,
  reference: WorkItemReference,
): Promise<SyncResult> {
  try {
    const store = await sessionWorkItemStore($);
    return await store.refreshChildren(reference, () => refreshList($));
  } catch (error) {
    return { kind: 'unavailable', message: messageOf(error) };
  }
}

/** Archives the item on one list tab, or brings it back, then re-lists; the outcome is the list's notice. */
export async function archiveItem(
  $: EngineInterface,
  entry: Archived,
  { isArchived }: { readonly isArchived: boolean },
): Promise<void> {
  await runPaneAction($, isArchived ? 'itemArchived' : 'itemUnarchived', async () => {
    const failure = await archiveFailure($, entry, isArchived);
    await noteArchive($, entry, { isArchived, failure });
    return failure === undefined ? 'done' : 'failed';
  });
}

/** Why the archive could not be set, or undefined where it was. */
async function archiveFailure(
  $: EngineInterface,
  entry: Archived,
  isArchived: boolean,
): Promise<string | undefined> {
  try {
    await setArchived($, entry, { isArchived });
    return undefined;
  } catch (error) {
    return firstLine(messageOf(error));
  }
}

async function noteArchive(
  $: EngineInterface,
  entry: Archived,
  { isArchived, failure }: { readonly isArchived: boolean; readonly failure: string | undefined },
): Promise<void> {
  const done = isArchived ? 'Archived' : 'Unarchived';
  const failed = `${isArchived ? 'Archive' : 'Unarchive'} of ${entry.key} failed: ${failure}`;
  const text = failure === undefined ? `${done} ${entry.key}.` : failed;
  await update($, listNotice, () => ({ failed: failure !== undefined, text }));
  await refreshList($);
  // A failure stays until the next Archive or Unarchive.
  if (failure === undefined) void clearNoticeOnceRead($, text);
}

/** Takes the notice off the list once there has been time to read it, unless a later one stands in its place. */
async function clearNoticeOnceRead($: EngineInterface, text: string): Promise<void> {
  try {
    await $.clock.sleep(NOTICE_SHOWN_MS);
  } catch (error) {
    // The session ended with the notice on show.
    $.ui.log(`Jira: the list's notice was not cleared: ${messageOf(error)}`, { to: 'debug' });
    return;
  }
  await update($, listNotice, (held) => (held?.text === text ? null : held));
}

/** Reads the lists again where the pane has read them before. */
export async function refreshListsIfListed($: EngineInterface): Promise<void> {
  if ((await read($, lastListedAt)) !== null) await refreshList($);
}

/** Keeps the element the focus ring is on, so `keepRing` can put it back on a footer control after the rows change. */
export async function rememberRing($: EngineInterface, element: string | undefined): Promise<void> {
  await update($, ring, () => element ?? null);
}

/**
 * Puts the focus ring back on the footer control it was on before rows above it came or went:
 * the engine keeps the ring's place in the tab order, not its element, so a change to the rows
 * leaves the ring that many stops along. Call it once the rows are written. It moves the epoch
 * the footer buttons are keyed by, which a drawing reads before it reads the rows, so the key
 * asked for is one only a drawing of the new rows brings, and the engine holds the focus until
 * that drawing. A focus on the key already drawn would be undone by the redraw to come.
 */
async function keepRing($: EngineInterface): Promise<void> {
  const held = (await read($, ring))?.split(':')[0];
  const name = FOOTER_CONTROLS.find((control) => control === held);
  if (name === undefined) return;
  await update($, rowsEpoch, (cur) => cur + 1);
  // Read back, not taken from the bump: where two changes overlap, both ask for the newest key, the only one a drawing is sure to bring.
  try {
    await $.ui.focus({ requestId: PANE, key: footerKey(name, await read($, rowsEpoch)) });
  } catch {
    // Best effort: the wait for the key is bounded, and a shut pane or a view with no footer never draws it.
  }
}

/** Flips whether Done rows are listed and keeps the choice for the next session: the lists leave them out as they draw. */
export function toggleHideDone($: EngineInterface): Promise<void> {
  return runPaneAction($, 'hideDoneToggled', async () => {
    await update($, hideDone, (cur) => !cur);
    await $.store.set(HIDE_DONE_KEY, await read($, hideDone));
    await keepRing($);
  });
}

/** Flips whether the lists draw the archived rows, which they hold either way. */
export function toggleShowArchived($: EngineInterface): Promise<void> {
  return runPaneAction($, 'showArchivedToggled', async () => {
    await update($, showArchived, (cur) => !cur);
    await keepRing($);
  });
}

/**
 * Keeps the Sort by choice of one list tab, for this session and the next. Both lists sort
 * from the dates on the rows they hold, and a pick leaves the row count alone, so the redraw
 * it causes finds the Select at the same stop of the ring.
 */
export function selectSort(
  $: EngineInterface,
  which: 'list' | 'recent',
  by: SortBy,
): Promise<void> {
  return runPaneAction($, 'sortChanged', async () => {
    // One atom per branch, not a conditional reference: the engine's state scan reads only a
    // reference it can name, so it lists what each module writes.
    if (which === 'list') await update($, epicSort, () => by);
    else await update($, recentSort, () => by);
    await $.store.set(SORT_KEYS[which], by);
  });
}

/**
 * Steps a list's sort on one option: what the terminal's Sort button presses to, since that
 * surface draws no Select. `nextSort` says why.
 */
export async function cycleSort($: EngineInterface, which: 'list' | 'recent'): Promise<void> {
  const by = which === 'list' ? await read($, epicSort) : await read($, recentSort);
  await selectSort($, which, nextSort(by));
}

/** The Switcheroo gate behind the early access line in Settings. */
const EARLY_ACCESS_GATE = 'first-fg-atlassian-agent-plugin';

/** Reads whether the signed-in account has the early access feature gate. Off where it cannot be read. */
export async function loadEarlyAccess($: EngineInterface): Promise<void> {
  try {
    const gate = await sessionFeatureGate($, EARLY_ACCESS_GATE);
    await update($, isEarlyAccess, () => gate.isEnabled);
  } catch (error) {
    // The caller drops the promise, so a throw would be an unhandled rejection.
    $.ui.log(`Jira: early access could not be read. ${messageOf(error)}`, { to: 'debug' });
  }
}

/** Switches the tab and counts it as the person's choice. */
export async function selectTab($: EngineInterface, which: View): Promise<void> {
  await showTab($, which);
  reportAnalytics($, { kind: 'pane-tab-selected', paneTab: paneTabOf(which) });
}

/** Switches the tab and loads what it shows; the two list tabs are kept for the next session. */
export async function showTab($: EngineInterface, which: View): Promise<void> {
  await pickTab($, which);
  // The notice speaks of the list it was raised on, and the two lists share it.
  await update($, listNotice, () => null);
  if (which === 'recent' || which === 'list') await $.store.set(TAB_KEY, which);
  if (which === 'settings') void loadEarlyAccess($);
  if (which === 'setup') void loadSetupTab($);
}

/** Shows a tab as the pane's pick: the first listing does not move it to a list. */
export async function pickTab($: EngineInterface, which: View): Promise<void> {
  await update($, tabPicked, () => true);
  await update($, view, () => which);
}

/** The tab's name in analytics: the Epics tab's view is called `list`, and the review tab, which has no name there, is reported as the Item tab. */
function paneTabOf(which: View): PaneTab {
  if (which === 'review') return 'item';
  return which === 'list' ? 'epics' : which;
}

/**
 * Reports that the pane was opened, and on which tab; call it once the first-open rule has chosen the view.
 * `paneTab` names the tab where the caller is about to switch to it, as opening a work item does: the view
 * is read now, before that switch has run.
 */
async function reportPaneOpened(
  $: EngineInterface,
  source: PaneOpenSource,
  { firstOpen, paneTab }: { readonly firstOpen: boolean; readonly paneTab?: PaneTab },
): Promise<void> {
  reportAnalytics($, {
    kind: 'pane-opened',
    openSource: source,
    firstOpen,
    paneTab: paneTab ?? paneTabOf(await read($, view)),
  });
}

/** Reports a Settings row changed to `value`. */
export function reportPaneSetting(
  $: EngineInterface,
  name: SettingName | 'theme',
  value: 'on' | 'off' | Theme,
): void {
  reportAnalytics($, { kind: 'pane-setting-changed', settingName: name, settingValue: value });
}

/**
 * Points the graph view at `key` and switches to it, with `select` the
 * selected node; absent, a selection in another epic is cleared.
 */
export function openGraph($: EngineInterface, key: string, select?: string): Promise<void> {
  return runPaneAction($, 'graphOpened', async () => {
    const current = await read($, graphEpic);
    if (select !== undefined) await update($, selected, () => select);
    else if (current !== key) await update($, selected, () => null);
    await update($, graphEpic, () => key);
    await update($, view, () => 'graph');
  });
}

/** Switches the pane to the other colour mode and keeps the choice. */
export async function toggleTheme($: EngineInterface): Promise<void> {
  const next = otherTheme(await read($, theme));
  await update($, theme, () => next);
  await $.store.set(THEME_KEY, next);
  reportPaneSetting($, 'theme', next);
}

/** Opens the pane for `source` and reports the open where a surface draws it, which it answers; only the session start's open leaves the focus where it is. */
export async function openPaneFrom(
  $: EngineInterface,
  source: PaneOpenSource,
  { firstOpen = false, paneTab }: { readonly firstOpen?: boolean; readonly paneTab?: PaneTab } = {},
): Promise<boolean> {
  const isPlaced = await openPane($, source !== 'session-start');
  if (isPlaced) void reportPaneOpened($, source, { firstOpen, paneTab });
  return isPlaced;
}

/**
 * Opens the pane with the surface's own fill dropped: the engine's backdrop around the body
 * follows the engine's theme, not the pane's colour toggle, so the terminal shows through.
 * True where a surface draws the pane now.
 */
async function openPane($: EngineInterface, focus: boolean): Promise<boolean> {
  const backgroundColor = 'transparent';
  const { isPlaced } = await $.ui.open(
    focus
      ? { id: PANE, title: 'Jira', focus, backgroundColor }
      : { id: PANE, title: 'Jira', backgroundColor },
  );
  return isPlaced;
}

/** On the first open the pane has ever had, points it at the Guide and records that it has been shown; true where it did. */
export async function showGuideOnFirstOpen($: EngineInterface): Promise<boolean> {
  if ((await $.store.get(GUIDE_SEEN_KEY)) === true) return false;
  await pickTab($, 'guide');
  await $.store.set(GUIDE_SEEN_KEY, true);
  return true;
}

/** Opens the pane on the Guide for a tool and records it as shown; false where no surface draws the pane. */
export async function openGuide($: EngineInterface): Promise<boolean> {
  if (!(await openPaneFrom($, 'tool', { paneTab: 'guide' }))) return false;
  await showTab($, 'guide');
  await $.store.set(GUIDE_SEEN_KEY, true);
  return true;
}

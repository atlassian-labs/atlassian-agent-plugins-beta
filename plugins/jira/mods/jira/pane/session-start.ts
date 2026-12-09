import { atom, read, update } from 'claude-code';
import type { EngineInterface } from 'claude-code';

import { openPaneFrom, pickTab, refreshList, showGuideOnFirstOpen } from './actions';
import { onStoreFeed } from '../store/index';
import { DEFAULT_THEME, isTheme } from './palette';
import { reflectStoreFeed } from './reflect-store-feed';
import {
  HIDE_DONE_KEY,
  loadSettings,
  SETTING_DEFAULTS,
  SORT_KEYS,
  TAB_KEY,
  THEME_KEY,
} from './shared';
import { DEFAULT_SORT, isSortBy } from './sort';
import type { SortBy, Theme } from '../types';

const theme = atom({ plugin: 'jira', key: 'theme' } as const, DEFAULT_THEME as Theme);
const hideDone = atom({ plugin: 'jira', key: 'hideDone' } as const, false);
const epicSort = atom({ plugin: 'jira', key: 'epicSort' } as const, DEFAULT_SORT as SortBy);
const recentSort = atom({ plugin: 'jira', key: 'recentSort' } as const, DEFAULT_SORT as SortBy);
const openAtStart = atom(
  { plugin: 'jira', key: 'openAtStart' } as const,
  SETTING_DEFAULTS.openAtStart,
);
const showEpicsTab = atom(
  { plugin: 'jira', key: 'showEpicsTab' } as const,
  SETTING_DEFAULTS.showEpicsTab,
);
const showRecentWorkTab = atom(
  { plugin: 'jira', key: 'showRecentWorkTab' } as const,
  SETTING_DEFAULTS.showRecentWorkTab,
);
const reviewPullRequest = atom(
  { plugin: 'jira', key: 'reviewPullRequest' } as const,
  SETTING_DEFAULTS.reviewPullRequest,
);
const reviewComment = atom(
  { plugin: 'jira', key: 'reviewComment' } as const,
  SETTING_DEFAULTS.reviewComment,
);

/** Readies the pane for a session: what earlier sessions kept, then the pane itself where it is set to open at start. */
export async function startPane($: EngineInterface): Promise<void> {
  onStoreFeed((feed) => reflectStoreFeed($, feed));
  await restoreKeptState($);
  // A closed pane has nothing to show a list or the Guide to; the first `/jira-view` does both.
  if (!(await read($, openAtStart))) return;
  const firstOpen = await showGuideOnFirstOpen($);
  void refreshList($);
  void openPaneFrom($, 'session-start', { firstOpen });
}

async function restoreKeptState($: EngineInterface): Promise<void> {
  const stored = await $.store.get(THEME_KEY);
  if (isTheme(stored)) await update($, theme, () => stored);
  const tab = await $.store.get(TAB_KEY);
  if (tab === 'recent' || tab === 'list') await pickTab($, tab);
  if ((await $.store.get(HIDE_DONE_KEY)) === true) await update($, hideDone, () => true);
  // Each list tab's Sort by choice is restored on its own: one tab's pick never moves the other's.
  const keptEpicSort = await $.store.get(SORT_KEYS.list);
  if (isSortBy(keptEpicSort)) await update($, epicSort, () => keptEpicSort);
  const keptRecentSort = await $.store.get(SORT_KEYS.recent);
  if (isSortBy(keptRecentSort)) await update($, recentSort, () => keptRecentSort);
  const settings = await loadSettings($);
  await update($, openAtStart, () => settings.openAtStart);
  await update($, showEpicsTab, () => settings.showEpicsTab);
  await update($, showRecentWorkTab, () => settings.showRecentWorkTab);
  await update($, reviewPullRequest, () => settings.reviewPullRequest);
  await update($, reviewComment, () => settings.reviewComment);
}

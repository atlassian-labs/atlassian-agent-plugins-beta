import type { EngineInterface } from 'claude-code';

import { loadReviewSettings, REVIEW_SETTING_DEFAULTS, REVIEW_SETTING_KEYS } from '../publish/index';
import type { FeedbackForm, ItemView, View } from '../types';

export const PANE = 'jira-view';
/** Rows the header takes: the view tabs row, and its margin. */
export const HEADER_ROWS = 2;
/** Rows the footer takes: the Settings, Guide, Feedback and theme row, and its margin. */
export const TABS_ROWS = 2;
/** The label of the control that reads a list again. */
export const RELIST_LABEL = 'Re-list';

/** The store key the last list tab chosen is kept under, across sessions. */
export const TAB_KEY = 'tab';

/** The store key the chosen colour mode is kept under, across sessions. */
export const THEME_KEY = 'theme';

/** The store key the choice to hide Done rows is kept under, across sessions. */
export const HIDE_DONE_KEY = 'hideDone';

/** One store key per list tab's Sort by choice: each tab keeps its own, across sessions. */
export const SORT_KEYS = { list: 'epicSort', recent: 'recentSort' } as const;

/** The list controls keyed by `footerKey`, in the order the terminal's footer draws them; `sort` is whichever list's is up. */
export const FOOTER_CONTROLS = ['filter', 'archived', 'done', 'sort'] as const;

export type FooterControl = (typeof FOOTER_CONTROLS)[number];

/**
 * A footer control's key: its name and the rows' epoch. The epoch moves when the rows change
 * while the focus ring is on one of these, so the key after a change is a key only a
 * drawing of the new rows has.
 */
export const footerKey = (name: FooterControl, epoch: number): string => `${name}:${epoch}`;

/** Set once the pane has opened for the first time: from then on it opens on the list, not the Guide. */
export const GUIDE_SEEN_KEY = 'guideSeen';

/** One store key per setting, kept across sessions as the theme is. */
export const SETTING_KEYS = {
  openAtStart: 'openAtStart',
  showEpicsTab: 'showEpicsTab',
  showRecentWorkTab: 'showRecentWorkTab',
  ...REVIEW_SETTING_KEYS,
} as const;

/** What a setting reads as where the store holds nothing, or not a boolean. */
export const SETTING_DEFAULTS = {
  openAtStart: false,
  showEpicsTab: true,
  showRecentWorkTab: true,
  ...REVIEW_SETTING_DEFAULTS,
} as const;

/** Every setting from the store, defaults filled in: the pane's own, and the review settings as `publish/` reads them. */
export async function loadSettings($: EngineInterface) {
  const stored = async (name: keyof typeof SETTING_KEYS): Promise<boolean> => {
    const value = await $.store.get(SETTING_KEYS[name]);
    return typeof value === 'boolean' ? value : SETTING_DEFAULTS[name];
  };
  const openAtStart = await stored('openAtStart');
  const epicsShown = await stored('showEpicsTab');
  const recent = await stored('showRecentWorkTab');
  // Both hidden reads as both shown: the pane never has zero lists.
  const anyList = epicsShown || recent;
  return {
    openAtStart,
    showEpicsTab: anyList ? epicsShown : true,
    showRecentWorkTab: anyList ? recent : true,
    ...(await loadReviewSettings($)),
  };
}

/** Each view's name, as its tab, the Guide and Back give it. */
export const VIEW_NAME: Record<View, string> = {
  recent: 'Recent work',
  item: 'Item',
  list: 'Epics',
  graph: 'Graph',
  review: 'Draft',
  settings: 'Settings',
  guide: 'Guide',
  feedback: 'Feedback',
  setup: 'Setup',
};

/** What the view menu calls the review tab while a new work item's draft waits on it. */
export const DRAFT_TAB_NAME = 'Create Work Item (Draft)';

/** The view the pane opens on, until a first-ever open or a kept tab picks another. */
export const DEFAULT_VIEW: View = 'recent';

/** Whether the list includes the archived epics before the user asks for them. */
export const SHOW_ARCHIVED_DEFAULT = false;

/** The item view before any item is asked for. */
export const NO_ITEM: ItemView = {
  reference: null,
  answer: null,
  read: 'idle',
  missedChange: null,
};

/** The feedback form before anything is entered. */
export const NO_FEEDBACK: FeedbackForm = {
  text: '',
  type: 'comment',
  sentiment: null,
  canContact: false,
  isSending: false,
  notice: null,
};

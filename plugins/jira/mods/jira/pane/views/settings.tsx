import { atom, read, update } from 'claude-code';
import type { EngineInterface, RenderElement } from 'claude-code';

import { reportPaneSetting } from '../actions';
import type { ViewContext } from '../chrome';
import { SETTING_DEFAULTS, SETTING_KEYS } from '../shared';
import type { SettingName, SettingsNotice } from '../../types';
import { nativeSettings } from './settings-native';
import type { SettingState, SettingsShown } from './settings-shown';
import { terminalSettings } from './settings-terminal';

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
const isEarlyAccess = atom({ plugin: 'jira', key: 'isEarlyAccess' } as const, false);
const settingsNotice = atom(
  { plugin: 'jira', key: 'settingsNotice' } as const,
  null as SettingsNotice | null,
);

const LAST_LIST = 'At least one of the two list tabs has to stay on.';

export async function drawSettings($: EngineInterface, ctx: ViewContext): Promise<RenderElement> {
  const epicsTab = await read($, showEpicsTab);
  const recentTab = await read($, showRecentWorkTab);
  const shown: SettingsShown = {
    groups: [
      {
        heading: 'Pane',
        rows: [
          {
            name: 'openAtStart',
            hotkey: 'o',
            label: 'Open at session start',
            help: 'Opens this pane when a session starts.',
            state: (await read($, openAtStart)) ? 'on' : 'off',
            onPress: () => void toggleOpenAtStart($),
          },
          {
            name: 'showEpicsTab',
            hotkey: 'e',
            label: 'Show the Epics tab',
            help: 'Lists epics with their work items and progress.',
            ...listTabState(epicsTab, recentTab),
            onPress: () => void toggleShowEpicsTab($),
          },
          {
            name: 'showRecentWorkTab',
            hotkey: 'w',
            label: 'Show the Recent work tab',
            help: 'Lists the latest work items Claude touched.',
            ...listTabState(recentTab, epicsTab),
            onPress: () => void toggleShowRecentWorkTab($),
          },
        ],
      },
      {
        heading: 'Publishing',
        rows: [
          {
            name: 'reviewPullRequest',
            hotkey: 'p',
            label: 'Review pull request descriptions',
            help: 'Shows a pull request description for approval before the pull request is raised.',
            state: (await read($, reviewPullRequest)) ? 'on' : 'off',
            onPress: () => void toggleReviewPullRequest($),
          },
          {
            name: 'reviewComment',
            hotkey: 'c',
            label: 'Review work summaries',
            help: 'Shows a work summary for approval before it is posted to the work item.',
            state: (await read($, reviewComment)) ? 'on' : 'off',
            onPress: () => void toggleReviewComment($),
          },
        ],
      },
    ],
    notice: await read($, settingsNotice),
    isEarlyAccess: await read($, isEarlyAccess),
  };
  return ctx.isTerminal ? terminalSettings(ctx, shown) : nativeSettings(ctx, shown);
}

/** Locked where it is the only list tab on. */
function listTabState(isShown: boolean, isOtherShown: boolean): SettingState {
  if (isShown && !isOtherShown) return { state: 'locked', lockReason: LAST_LIST };
  return { state: isShown ? 'on' : 'off' };
}

/**
 * One toggle per setting: the engine's scan refuses `read` or `update` on an
 * atom passed as a parameter. Each flips from the value held now, not the one
 * drawn, so two presses before a redraw flip it twice.
 */
async function toggleOpenAtStart($: EngineInterface): Promise<void> {
  await update($, openAtStart, (current) => !current);
  await keepToggleSetting($, 'openAtStart', await read($, openAtStart));
}

/** Turning a list tab off is refused where it is the one left on: the pane never has zero lists. */
async function toggleShowEpicsTab($: EngineInterface): Promise<void> {
  if ((await read($, showEpicsTab)) && !(await read($, showRecentWorkTab))) {
    await update($, settingsNotice, (): SettingsNotice => ({
      setting: 'showEpicsTab',
      text: LAST_LIST,
    }));
    return;
  }
  await update($, showEpicsTab, (current) => !current);
  await keepToggleSetting($, 'showEpicsTab', await read($, showEpicsTab));
}

async function toggleShowRecentWorkTab($: EngineInterface): Promise<void> {
  if ((await read($, showRecentWorkTab)) && !(await read($, showEpicsTab))) {
    await update($, settingsNotice, (): SettingsNotice => ({
      setting: 'showRecentWorkTab',
      text: LAST_LIST,
    }));
    return;
  }
  await update($, showRecentWorkTab, (current) => !current);
  await keepToggleSetting($, 'showRecentWorkTab', await read($, showRecentWorkTab));
}

async function toggleReviewPullRequest($: EngineInterface): Promise<void> {
  await update($, reviewPullRequest, (current) => !current);
  await keepToggleSetting($, 'reviewPullRequest', await read($, reviewPullRequest));
}

async function toggleReviewComment($: EngineInterface): Promise<void> {
  await update($, reviewComment, (current) => !current);
  await keepToggleSetting($, 'reviewComment', await read($, reviewComment));
}

/** Clears the notice, keeps the toggled value for later sessions and reports it. */
async function keepToggleSetting(
  $: EngineInterface,
  name: SettingName,
  isOn: boolean,
): Promise<void> {
  await update($, settingsNotice, () => null);
  await $.store.set(SETTING_KEYS[name], isOn);
  reportPaneSetting($, name, isOn ? 'on' : 'off');
}

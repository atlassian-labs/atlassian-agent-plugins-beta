import type { SettingName, SettingsNotice } from '../../types';
import type { SwitchState } from '../vectors';

/** The line under the view's title, on every surface. */
export const SETTINGS_HELP = 'Kept for you across sessions and repositories.';

/** The line shown where the signed-in account has early access, on every surface. */
export const EARLY_ACCESS_LINE = 'Early access: on';

/** One on/off setting as the Settings view draws it. */
export type SettingRow = {
  name: SettingName;
  /** The key that presses it on the terminal. */
  hotkey: string;
  label: string;
  /** One line saying what the setting does. */
  help: string;
  onPress: () => void;
} & SettingState;

/** Where a setting stands: off or on, or on and not to be turned off, with why. */
export type SettingState =
  { state: Exclude<SwitchState, 'locked'> } | { state: 'locked'; lockReason: string };

/** What the Settings view draws, on every surface. */
export type SettingsShown = {
  groups: readonly { readonly heading: string; readonly rows: readonly SettingRow[] }[];
  notice: SettingsNotice | null;
  isEarlyAccess: boolean;
};

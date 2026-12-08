import type { RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import type { SettingName } from '../../types';
import { EARLY_ACCESS_LINE, SETTINGS_HELP, type SettingsShown } from './settings-shown';

/** The settings the terminal draws their line of help under. */
const HELP_DRAWN_UNDER: readonly SettingName[] = ['reviewPullRequest', 'reviewComment'];

/** The Settings tab on the terminal: a hotkeyed row a setting, each led by a box typed on or off. */
export function terminalSettings(
  ctx: ViewContext,
  { groups, notice, isEarlyAccess }: SettingsShown,
): RenderElement {
  const { P, Text, ui } = ctx;
  const { Box, Button } = ui;
  return (
    <Box flexDirection="column" width="100%" backgroundColor={P.background}>
      <Text bold>Settings</Text>
      <Text dimColor>{SETTINGS_HELP}</Text>
      <Box flexDirection="column" marginTop={1}>
        {groups
          .flatMap((group) => group.rows)
          .flatMap((row) => [
            // The engine draws the hotkey in front of the button, as it does for the tabs.
            <Button key={`setting:${row.name}`} hotkey={row.hotkey} plain onPress={row.onPress}>
              <Text color={row.state === 'off' ? P.dim : P.success} bold>
                {`[${row.state === 'off' ? ' ' : 'x'}] `}
              </Text>
              <Text>{row.label}</Text>
            </Button>,
            ...(HELP_DRAWN_UNDER.includes(row.name)
              ? [<Text dimColor>{`    ${row.help}`}</Text>]
              : []),
          ])}
      </Box>
      {isEarlyAccess && (
        <Box key="early-access" marginTop={1}>
          <Text color={P.success}>{EARLY_ACCESS_LINE}</Text>
        </Box>
      )}
      {notice !== null && (
        <Box marginTop={1} flexDirection="row">
          <Text color={P.warning} bold>
            {'⚠ '}
          </Text>
          <Text color={P.warning}>{notice.text}</Text>
        </Box>
      )}
    </Box>
  );
}

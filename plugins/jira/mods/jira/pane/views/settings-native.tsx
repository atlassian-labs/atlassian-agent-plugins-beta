import type { RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import type { SettingsNotice } from '../../types';
import { SWITCH_NAME, pressArea, pressableText, switchMark } from './native-rows';
import {
  EARLY_ACCESS_LINE,
  SETTINGS_HELP,
  type SettingRow,
  type SettingsShown,
} from './settings-shown';

/** The Settings view off the terminal: under each group's heading, a row a setting with its name and help beside a drawn switch. */
export function nativeSettings(
  ctx: ViewContext,
  { groups, notice, isEarlyAccess }: SettingsShown,
): RenderElement {
  const { Text, ui } = ctx;
  return (
    <ui.Box flexDirection="column" width="100%">
      <Text size="heading" weight="semibold">
        Settings
      </Text>
      <Text size="footnote" dimColor>
        {SETTINGS_HELP}
      </Text>
      {groups.flatMap((group) => [
        <ui.Box key={`group:${group.heading}`} marginTop="md" flexShrink={0}>
          <Text size="footnote" weight="semibold" dimColor>
            {group.heading}
          </Text>
        </ui.Box>,
        ...group.rows.map((row) => settingRow(ctx, row, notice)),
      ])}
      {isEarlyAccess && (
        <ui.Box key="early-access" marginTop="md" flexShrink={0}>
          <Text size="footnote" color={ctx.P.success}>
            {EARLY_ACCESS_LINE}
          </Text>
        </ui.Box>
      )}
    </ui.Box>
  );
}

/** One setting: its name over its help and what there is to say of it, its switch at the row's end, and a press over the whole row where it can be flipped. */
function settingRow(
  ctx: ViewContext,
  row: SettingRow,
  notice: SettingsNotice | null,
): RenderElement {
  const { Text } = ctx;
  const { Box } = ctx.ui;
  const press = {
    key: `setting:${row.name}`,
    label: `${row.label}: ${SWITCH_NAME[row.state]}`,
    onPress: row.onPress,
  };
  const isPressable = row.state !== 'locked';
  const name = (
    <Text weight="medium" wrap="wrap">
      {row.label}
    </Text>
  );
  return (
    <Box
      key={`row:${row.name}`}
      flexDirection="row"
      gap="md"
      alignItems="center"
      marginTop="sm"
      flexShrink={0}
      overflow="hidden"
    >
      <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
        {isPressable ? pressableText(ctx, press, name) : name}
        <Text size="footnote" dimColor wrap="wrap">
          {row.help}
        </Text>
        {rowNote(ctx, row, notice)}
      </Box>
      {switchMark(ctx, row.state)}
      {isPressable && pressArea(ctx, press)}
    </Box>
  );
}

/** The line under a row's help: why it is locked, else what the last read or change of it failed with. */
function rowNote(
  ctx: ViewContext,
  row: SettingRow,
  notice: SettingsNotice | null,
): RenderElement | null {
  const { P, Text } = ctx;
  if (row.state === 'locked')
    return (
      <Text size="footnote" wrap="wrap">
        {row.lockReason}
      </Text>
    );
  if (notice?.setting !== row.name) return null;
  return (
    <Text size="footnote" color={P.warning} wrap="wrap">
      {`⚠ ${notice.text}`}
    </Text>
  );
}

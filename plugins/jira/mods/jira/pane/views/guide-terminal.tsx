import type { RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import { VIEW_NAME } from '../shared';
import { ASK_LOOK, askKey, GUIDE_HEADINGS, type GuideShown } from './guide-shown';

/** The cells the commands' column takes: the longest command and a gap. */
const COMMAND_COLUMNS = 19;

/** The Guide on the terminal: one string per row, so the height drawn is the height counted. */
export function terminalGuide(
  ctx: ViewContext,
  { about, signIn, tabs, commands, goodToKnow, onOpenView, onPressAsk }: GuideShown,
): RenderElement {
  const { P, Text, ui } = ctx;
  const { Box, Button } = ui;
  return (
    <Box flexDirection="column" width="100%" backgroundColor={P.background}>
      <Text bold>{VIEW_NAME.guide}</Text>
      <Text> </Text>
      {about.flatMap((paragraph, i) => [
        ...(i === 0 ? [] : [<Text> </Text>]),
        ...paragraph.map((line) => <Text>{line}</Text>),
      ])}
      <Text> </Text>
      <Text bold color={P.accent}>
        {GUIDE_HEADINGS.signIn}
      </Text>
      {signIn.map((line) => (
        <Text>{line}</Text>
      ))}
      <Text> </Text>
      <Text bold>{GUIDE_HEADINGS.tabs}</Text>
      {tabs.map(({ view, lines, asks }, i) => (
        <Box flexDirection="column" marginTop={i === 0 ? 0 : 1}>
          <Text color={P.accent} bold>
            {VIEW_NAME[view]}
          </Text>
          {lines.map((line) => (
            <Text>{`  ${line}`}</Text>
          ))}
          {asks.map((ask, j) => (
            <Box flexDirection="row">
              <Text dimColor>{`  "${ask.text}"  `}</Text>
              <Button key={askKey(view, ask, j)} plain onPress={() => onPressAsk(ask)}>
                <Text color={P.accent} bold>
                  {ASK_LOOK[ask.kind].button}
                </Text>
              </Button>
            </Box>
          ))}
        </Box>
      ))}
      <Text> </Text>
      <Text bold>{GUIDE_HEADINGS.commands}</Text>
      {commands.map(([command, text]) => (
        <Box flexDirection="row">
          <Box width={COMMAND_COLUMNS} flexShrink={0}>
            <Text color={P.accent}>{command}</Text>
          </Box>
          <Text>{text}</Text>
        </Box>
      ))}
      <Text> </Text>
      <Text bold>{GUIDE_HEADINGS.goodToKnow}</Text>
      {goodToKnow.map((paragraph, i) => (
        <Box flexDirection="column" marginTop={i === 0 ? 0 : 1}>
          {paragraph.map((line) => (
            <Text>{line}</Text>
          ))}
        </Box>
      ))}
      <Text> </Text>
      <Button key="guide:settings" plain onPress={() => onOpenView('settings')}>
        <Text color={P.accent} bold>
          {'[ Open Settings ]'}
        </Text>
      </Button>
    </Box>
  );
}

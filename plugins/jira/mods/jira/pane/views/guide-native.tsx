import type { RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import { VIEW_NAME } from '../shared';
import { ASK_LOOK, askKey, GUIDE_HEADINGS, type GuideShown, type GuideTab } from './guide-shown';
import { CARD } from './native-rows';

/** The Guide off the terminal: a title, the sign-in callout, a card per tab, then under each other heading a card of rows. */
export function nativeGuide(
  ctx: ViewContext,
  { about, signIn, tabs, commands, goodToKnow, onOpenView, onPressAsk }: GuideShown,
): RenderElement {
  const { P, Text, ui } = ctx;
  const { Box } = ui;
  return (
    <Box flexDirection="column" width="100%">
      <Text size="title" weight="semibold">
        {VIEW_NAME.guide}
      </Text>
      {about.map((paragraph, i) => (
        <Box key={`about:${i}`} marginTop="sm" flexShrink={0}>
          <Text wrap="wrap">{paragraph.join(' ')}</Text>
        </Box>
      ))}
      <Box
        flexDirection="column"
        gap="xs"
        marginTop="lg"
        flexShrink={0}
        {...CARD}
        borderColor={P.accent}
      >
        <Text weight="semibold" color={P.accent}>
          {GUIDE_HEADINGS.signIn}
        </Text>
        <Text wrap="wrap">{signIn.join(' ')}</Text>
      </Box>
      <Box flexDirection="column" marginTop="lg" flexShrink={0}>
        <Text size="heading" weight="semibold">
          {GUIDE_HEADINGS.tabs}
        </Text>
        <Box flexDirection="column" gap="sm" marginTop="sm">
          {tabs.map((tab) => tabCard(ctx, tab, { onOpenView, onPressAsk }))}
        </Box>
      </Box>
      {section(
        ctx,
        GUIDE_HEADINGS.commands,
        commands.map(([command, text]) => (
          // Wraps as a row, so what a command does drops under it where the card has no room beside it.
          <Box
            key={`command:${command}`}
            flexDirection="row"
            flexWrap="wrap"
            justifyContent="space-between"
            columnGap="md"
          >
            <Box flexShrink={0}>
              <Text mono weight="medium">
                {command}
              </Text>
            </Box>
            <Box flexShrink={1} minWidth={0}>
              <Text dimColor wrap="wrap">
                {text}
              </Text>
            </Box>
          </Box>
        )),
      )}
      {section(
        ctx,
        GUIDE_HEADINGS.goodToKnow,
        goodToKnow.map((paragraph, i) => (
          <Text key={`good-to-know:${i}`} wrap="wrap">
            {paragraph.join(' ')}
          </Text>
        )),
      )}
    </Box>
  );
}

/** One tab's card: its name and, where the tab row offers it, an Open button; what it holds, then what to ask Claude, each a button that puts it in the prompt box. */
function tabCard(
  ctx: ViewContext,
  { view, lines, asks, canOpen }: GuideTab,
  { onOpenView, onPressAsk }: Pick<GuideShown, 'onOpenView' | 'onPressAsk'>,
): RenderElement {
  const { P, Text, ui } = ctx;
  const { Box, Button } = ui;
  return (
    <Box key={`guide-tab:${view}`} flexDirection="column" gap="sm" flexShrink={0} {...CARD}>
      <Box flexDirection="row" gap="md" alignItems="center">
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          <Text weight="semibold">{VIEW_NAME[view]}</Text>
        </Box>
        {canOpen && (
          <Box flexShrink={0}>
            <Button
              key={`guide:${view}`}
              // A Text child: over a string the pane's Button drops the label that names it.
              label={`Open ${VIEW_NAME[view]}`}
              onPress={() => onOpenView(view)}
            >
              <Text>Open</Text>
            </Button>
          </Box>
        )}
      </Box>
      <Text wrap="wrap">{lines.join(' ')}</Text>
      {asks.length > 0 && (
        <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap="sm" rowGap="xs">
          <Text size="footnote" dimColor>
            Or ask Claude
          </Text>
          {asks.map((ask, i) => (
            <Button
              key={askKey(view, ask, i)}
              label={`${ASK_LOOK[ask.kind].label} "${ask.text}"`}
              onPress={() => onPressAsk(ask)}
            >
              <Text mono size="footnote" color={P.accent}>
                {`${ask.text} ${ASK_LOOK[ask.kind].mark}`}
              </Text>
            </Button>
          ))}
        </Box>
      )}
    </Box>
  );
}

/** A heading over its rows, the rows in a bordered card. */
function section(ctx: ViewContext, heading: string, rows: readonly RenderElement[]): RenderElement {
  const { Text, ui } = ctx;
  const { Box } = ui;
  return (
    <Box key={`section:${heading}`} flexDirection="column" marginTop="lg" flexShrink={0}>
      <Text size="heading" weight="semibold">
        {heading}
      </Text>
      <Box flexDirection="column" gap="md" marginTop="sm" {...CARD}>
        {rows}
      </Box>
    </Box>
  );
}

import type { RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import { drawFieldBox } from './field-box';
import { SITE_WORDING, siteHelp, siteQuestion, type SiteChoiceShown } from './site-choice-shown';

/** Hotkeys of the offered sites, in the order drawn; a site past the last has none. */
const SITE_HOTKEYS = '123456789';

/** What Enter in the field does, in a word. */
const ENTER_LABEL = { 'work-item': 'show', project: 'use' } as const;

/** The site choice on the terminal: each offered site as a hotkeyed button, a field for any other, and a bracketed submit beside Cancel. */
export function terminalSiteChoice(ctx: ViewContext, shown: SiteChoiceShown): RenderElement {
  const { P, Text, ui } = ctx;
  const { Box, Button, Input } = ui;
  const { choice } = shown;
  const wording = SITE_WORDING[choice.subject];

  return (
    <Box flexDirection="column" width="100%" backgroundColor={P.background}>
      <Text bold>{siteQuestion(choice)}</Text>
      <Text dimColor wrap="wrap">
        {siteHelp(choice)}
      </Text>
      {choice.unlistedNotice !== null && (
        <Text color={P.warning} wrap="wrap">
          {choice.unlistedNotice}
        </Text>
      )}
      <Box flexDirection="column" marginTop={1}>
        {choice.siteUrls.map((siteUrl, index) => (
          <Button
            key={`site:${siteUrl}`}
            hotkey={SITE_HOTKEYS[index]}
            plain
            autoFocus={index === 0 ? true : undefined}
            onPress={() => shown.onPressSite(siteUrl)}
          >
            <Text color={P.accent}>{new URL(siteUrl).host}</Text>
          </Button>
        ))}
      </Box>
      {drawFieldBox(
        ctx,
        <Input
          key="site:text"
          placeholder="Another site: example.atlassian.net, its URL or its cloud ID"
          value={choice.text}
          submitLabel={ENTER_LABEL[choice.subject]}
          autoFocus={choice.siteUrls.length > 0 ? undefined : true}
          onInput={shown.onInput}
          onSubmit={shown.onEnter}
        />,
      )}
      <Box flexDirection="row" marginTop={1} gap={2}>
        <Button key="site:show" plain onPress={shown.onPressTyped}>
          <Text color={P.accent} bold>
            {`[ ${choice.lookup.kind === 'resolving' ? wording.busy : wording.button} ]`}
          </Text>
        </Button>
        <Button key="site:cancel" plain onPress={shown.onCancel}>
          <Text dimColor>Cancel</Text>
        </Button>
      </Box>
      {choice.lookup.kind === 'refused' && (
        <Box marginTop={1}>
          <Text color={P.warning} wrap="wrap">
            {choice.lookup.notice}
          </Text>
        </Box>
      )}
    </Box>
  );
}

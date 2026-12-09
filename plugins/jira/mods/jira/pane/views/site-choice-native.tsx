import type { RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import type { SiteChoice } from '../../types';
import { CARD, clipEnterControl } from './native-rows';
import { SITE_WORDING, siteHelp, siteQuestion, type SiteChoiceShown } from './site-choice-shown';

/** What the field for another site takes, said in full: its placeholder is cut at the field's edge. */
const TYPED_SITE_HELP = 'Its address, such as example.atlassian.net, its URL or its cloud ID.';

const TYPED_SITE_PLACEHOLDER = 'example.atlassian.net';

/** The site choice off the terminal: the question as a heading, a card of the offered sites, each with its own button, a card for any other site, and Cancel. */
export function nativeSiteChoice(ctx: ViewContext, shown: SiteChoiceShown): RenderElement {
  const { P, Text, ui } = ctx;
  const { Box, Button } = ui;
  const { choice } = shown;
  return (
    // Room under the last thing drawn: the surface cuts its bottom edge where the view ends.
    <Box flexDirection="column" width="100%" paddingBottom="sm">
      <Text size="heading" weight="semibold" wrap="wrap">
        {siteQuestion(choice)}
      </Text>
      <Text size="footnote" dimColor wrap="wrap">
        {siteHelp(choice)}
      </Text>
      {choice.unlistedNotice !== null && (
        <Box marginTop="sm">
          <Text color={P.warning} wrap="wrap">
            {`⚠ ${choice.unlistedNotice}`}
          </Text>
        </Box>
      )}
      {choice.siteUrls.length > 0 && (
        <Box flexDirection="column" gap="sm" marginTop="md" flexShrink={0} {...CARD}>
          {choice.siteUrls.map((siteUrl) => offeredSite(ctx, shown, siteUrl))}
        </Box>
      )}
      {typedSite(ctx, shown)}
      <Box flexDirection="row" marginTop="md">
        <Button key="site:cancel" label="Cancel" onPress={shown.onCancel} />
      </Box>
    </Box>
  );
}

/** One offered site: its host beside the button that chooses it, which says so while the site is read, and under them why the last press of it showed nothing. */
function offeredSite(
  ctx: ViewContext,
  { choice, onPressSite }: SiteChoiceShown,
  siteUrl: string,
): RenderElement {
  const { Text, ui } = ctx;
  const { Box, Button } = ui;
  const { lookup } = choice;
  const host = new URL(siteUrl).host;
  const isAsked =
    lookup.kind !== 'idle' && lookup.asked.kind === 'offered' && lookup.asked.siteUrl === siteUrl;
  const isBusy = isAsked && lookup.kind === 'resolving';
  return (
    <Box key={`site-row:${siteUrl}`} flexDirection="column" gap="xs" flexShrink={0}>
      <Box flexDirection="row" gap="md" alignItems="center">
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          <Text weight="medium" wrap="truncate-end">
            {host}
          </Text>
        </Box>
        <Box flexShrink={0}>
          <Button
            key={`site:${siteUrl}`}
            // A Text child: over a string the pane's Button drops the label that names it.
            label={`Choose ${host}`}
            dimColor={isBusy}
            autoFocus={choice.siteUrls[0] === siteUrl ? true : undefined}
            onPress={() => onPressSite(siteUrl)}
          >
            <Text>{isBusy ? SITE_WORDING[choice.subject].busy : 'Choose'}</Text>
          </Button>
        </Box>
      </Box>
      {isAsked && refusal(ctx, choice)}
    </Box>
  );
}

/** Any other site: what the field takes, the field beside the button that asks for the site typed, and under them why the last one typed showed nothing. */
function typedSite(ctx: ViewContext, shown: SiteChoiceShown): RenderElement {
  const { Text, ui } = ctx;
  const { Box, Button, Input } = ui;
  const { choice } = shown;
  const { lookup } = choice;
  const hasOfferedSites = choice.siteUrls.length > 0;
  const isAsked = lookup.kind !== 'idle' && lookup.asked.kind === 'typed';
  const isBusy = isAsked && lookup.kind === 'resolving';
  const wording = SITE_WORDING[choice.subject];
  return (
    <Box key="site-typed" flexDirection="column" gap="xs" marginTop="md" flexShrink={0} {...CARD}>
      {hasOfferedSites && <Text weight="semibold">Another site</Text>}
      <Text size="footnote" dimColor wrap="wrap">
        {TYPED_SITE_HELP}
      </Text>
      <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap="sm" rowGap="xs">
        {clipEnterControl(
          ctx,
          <Input
            key="site:text"
            placeholder={TYPED_SITE_PLACEHOLDER}
            value={choice.text}
            submitLabel=""
            autoFocus={hasOfferedSites ? undefined : true}
            onInput={shown.onInput}
            onSubmit={shown.onEnter}
          />,
        )}
        <Button
          key="site:show"
          label={isBusy ? wording.busy : wording.button}
          dimColor={isBusy}
          onPress={shown.onPressTyped}
        />
      </Box>
      {isAsked && refusal(ctx, choice)}
    </Box>
  );
}

/** Why the site last asked for showed nothing; null where it was not refused. */
function refusal(ctx: ViewContext, { lookup }: SiteChoice): RenderElement | null {
  if (lookup.kind !== 'refused') return null;
  return (
    <ctx.Text color={ctx.P.warning} wrap="wrap">
      {`⚠ ${lookup.notice}`}
    </ctx.Text>
  );
}

import type { EngineInterface, RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import {
  cancelSiteChoice,
  chooseOfferedSite,
  chooseSubmittedSite,
  chooseTypedSite,
  setTypedSiteText,
} from '../choose-site';
import type { SiteChoice } from '../../types';
import { nativeSiteChoice } from './site-choice-native';
import type { SiteChoiceShown } from './site-choice-shown';
import { terminalSiteChoice } from './site-choice-terminal';

/** The choice of the site a work item or project is on: each offered site, and a field for any other. */
export function drawSiteChoice(
  $: EngineInterface,
  ctx: ViewContext,
  choice: SiteChoice,
): RenderElement {
  const shown: SiteChoiceShown = {
    choice,
    onPressSite: (siteUrl) => void chooseOfferedSite($, siteUrl),
    onInput: (text) => void setTypedSiteText($, text),
    onEnter: (text) => void chooseSubmittedSite($, text),
    onPressTyped: () => void chooseTypedSite($),
    onCancel: () => void cancelSiteChoice($),
  };
  return ctx.isTerminal ? terminalSiteChoice(ctx, shown) : nativeSiteChoice(ctx, shown);
}

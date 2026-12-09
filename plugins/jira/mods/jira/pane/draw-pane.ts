import type { EngineInterface, RenderElement } from 'claude-code';

import { buildViewContext, type ViewContext } from './chrome';
import { watchForEnd } from './terminal-scroll';
import { drawFeedback } from './views/feedback';
import { drawGraph } from './views/graph';
import { drawGuide } from './views/guide';
import { drawItem } from './views/item';
import { drawList } from './views/list';
import { drawRecent } from './views/recent';
import { drawReview } from './views/review';
import { drawSettings } from './views/settings';
import { drawSetup } from './views/setup';

type PaneRender = Parameters<typeof buildViewContext>[1];

/**
 * The one pane. Its views are tabs of our own drawing, switched by the `view` value, not panes of
 * the engine's: the engine shows a pane opened from a press in another only under rules of its
 * own, and places one reopened below 110 columns not at all, so one pane it is.
 */
export async function drawPane($: EngineInterface, render: PaneRender): Promise<RenderElement> {
  watchForEnd($, render.surface);
  const ctx = await buildViewContext($, render);
  // Recent work and Epics frame themselves: their own footer buttons must sit outside the
  // clipped, scrollable body, which only `frame`'s caller can arrange.
  if (ctx.current === 'recent') return drawRecent($, ctx);
  if (ctx.current === 'list') return drawList($, ctx);
  return ctx.frame(await drawFramedView($, ctx));
}

/** The body of a view `frame` draws around. */
async function drawFramedView($: EngineInterface, ctx: ViewContext): Promise<RenderElement> {
  if (ctx.current === 'graph') return drawGraph($, ctx);
  if (ctx.current === 'item') return drawItem($, ctx);
  if (ctx.current === 'review') return drawReview($, ctx);
  if (ctx.current === 'settings') return drawSettings($, ctx);
  if (ctx.current === 'feedback') return drawFeedback($, ctx);
  if (ctx.current === 'setup') return drawSetup($, ctx);
  return drawGuide($, ctx);
}

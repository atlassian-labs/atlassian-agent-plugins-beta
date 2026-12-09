import { atom, read } from 'claude-code';
import type { EngineInterface, RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import type { DraftReview, TextReview } from '../../types';
import { drawDraftReview } from './draft-review';
import { drawTextReview } from './text-review';

const draftReview = atom(
  { plugin: 'jira', key: 'draftReview' } as const,
  null as DraftReview | null,
);
const textReview = atom({ plugin: 'jira', key: 'textReview' } as const, null as TextReview | null);

/** The review tab: the draft that waits on the user, else the text; nothing where a review ended as the tab was drawn. */
export async function drawReview($: EngineInterface, ctx: ViewContext): Promise<RenderElement> {
  const draft = await read($, draftReview);
  if (draft !== null) return drawDraftReview($, ctx, draft);
  const text = await read($, textReview);
  if (text !== null) return drawTextReview($, ctx, text);
  return <ctx.ui.Box />;
}

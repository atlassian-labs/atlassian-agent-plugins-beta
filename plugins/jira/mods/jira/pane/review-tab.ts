import { atom, read } from 'claude-code';
import type { EngineInterface } from 'claude-code';

import type { DraftReview, TextReview } from '../types';
import { pickTab } from './actions';
import { DEFAULT_VIEW } from './shared';

const view = atom({ plugin: 'jira', key: 'view' } as const, DEFAULT_VIEW);
const draftReview = atom(
  { plugin: 'jira', key: 'draftReview' } as const,
  null as DraftReview | null,
);
const textReview = atom({ plugin: 'jira', key: 'textReview' } as const, null as TextReview | null);

/** Once no review waits, moves a pane still on the review tab to the Item tab, the view drawn in its place. */
export async function leaveReviewTab($: EngineInterface): Promise<void> {
  if ((await read($, view)) !== 'review') return;
  if ((await read($, draftReview)) !== null || (await read($, textReview)) !== null) return;
  await pickTab($, 'item');
}

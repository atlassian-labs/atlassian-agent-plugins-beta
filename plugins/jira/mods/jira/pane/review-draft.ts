import { atom, read, update } from 'claude-code';
import type { EngineInterface } from 'claude-code';

import { runPaneAction, type ActionOutcome } from '../analytics/index';
import { firstLine } from '../message';
import {
  createWorkItem,
  linkBlockers,
  renderSteps,
  type LinkMade,
  type Step,
} from '../publish/index';
import type { Write } from '../store/index';
import type { DraftReview, HeldDraft } from '../types';
import { openPaneFrom, pickTab } from './actions';
import { tellAgent } from './tell-agent';
import { leaveReviewTab } from './review-tab';
import { showCreatedItem } from './show-item';

const draftReview = atom(
  { plugin: 'jira', key: 'draftReview' } as const,
  null as DraftReview | null,
);

/** Shows the draft on the review tab in place of any other; false where no surface draws the pane, which then holds no draft. */
export async function showDraft(
  $: EngineInterface,
  draft: HeldDraft,
  redraft: string,
): Promise<boolean> {
  await update($, draftReview, () => ({ draft, redraft, changes: '', stage: 'reviewing' }));
  await pickTab($, 'review');
  if (await openPaneFrom($, 'tool')) return true;
  await closeDraft($);
  return false;
}

/** Drops a draft sent back for changes: it waits on the agent, not the user, so another review may take the tab. */
export async function dropRedraftingDraft($: EngineInterface): Promise<void> {
  await update($, draftReview, (draft) => (draft?.stage === 'redrafting' ? null : draft));
}

async function closeDraft($: EngineInterface): Promise<void> {
  await update($, draftReview, () => null);
  await leaveReviewTab($);
}

/** Creates the item from the draft shown, links it to the items it is blocked by or blocks, and shows it on the Item tab, then tells the agent how it went. */
export async function publishDraft($: EngineInterface): Promise<void> {
  const review = await read($, draftReview);
  if (review?.stage !== 'reviewing') return;
  await update(
    $,
    draftReview,
    (current) => current && { ...current, stage: 'publishing' as const },
  );
  await runPaneAction($, 'draftPublished', () => publish($, review));
}

async function publish($: EngineInterface, review: DraftReview): Promise<ActionOutcome> {
  const { draft } = review;
  const created = await createWorkItem($, draft);
  if (created.kind !== 'written') {
    await closeDraft($);
    await tellAgent($, notCreatedMessage(draft, created, review.redraft));
    return 'failed';
  }
  const { key } = created.item;
  const made =
    draft.blocking === null
      ? []
      : await linkBlockers($, { siteUrl: draft.siteUrl, key, id: created.item.id }, draft.blocking);
  await closeDraft($);
  const { siteUrl, parentKey } = draft;
  const parent = parentKey === undefined ? undefined : { siteUrl, key: parentKey };
  await showCreatedItem($, { siteUrl, key }, parent);
  await tellAgent($, createdMessage(draft, key, made));
  return 'done';
}

function createdMessage(draft: HeldDraft, key: string, made: readonly LinkMade[]): string {
  const created = `The user published ${aboutDraft(draft)}: created ${key} in ${draft.projectKey}, ${draft.siteUrl}/browse/${key}`;
  if (made.length === 0) return `${created}.`;
  const steps = renderSteps([
    { name: 'create', status: 'done', detail: key },
    ...made.map((link) => linkStep(link, key)),
  ]);
  if (made.every(({ write }) => write.kind === 'linked'))
    return [`${created}.`, ...steps].join('\n');
  return [
    `${created}, but not every link was made.`,
    ...steps,
    `Next: Do not call create_work_item again: ${key} exists. Tell the user which links failed and why, so they can add them in Jira.`,
  ].join('\n');
}

/** The link as a step, its detail saying how the linked item now reads against the new one. */
function linkStep({ link, write }: LinkMade, key: string): Step {
  const name = `link ${link.key}`;
  if (write.kind !== 'linked') return { name, status: 'failed', detail: firstLine(write.message) };
  const relation = link.relation === 'blocked-by' ? 'blocks' : 'is blocked by';
  return { name, status: 'done', detail: `${relation} ${key}` };
}

function notCreatedMessage(
  draft: HeldDraft,
  created: Exclude<Write, { kind: 'written' }>,
  redraft: string,
): string {
  const about = aboutDraft(draft);
  const reason = firstLine(created.message);
  if (created.kind === 'refused') {
    return `The user published ${about}, but Jira would not create it. It answered: ${reason} Where it names a field, ask the user for its value, then ${redraft}, with that value. Otherwise tell the user what Jira answered.`;
  }
  return `The user published ${about}, but the work item may or may not have been created: the write failed with: ${reason} Do not call create_work_item again: the item may exist. Tell the user to check ${draft.projectKey} in Jira.`;
}

function aboutDraft(draft: HeldDraft): string {
  return `the draft "${draft.summary}" in the Jira pane`;
}

/** Sends the draft back to the agent with what the user typed, and keeps it on show until the next draft replaces it; nothing is created. */
export async function requestDraftChanges($: EngineInterface): Promise<void> {
  const review = await read($, draftReview);
  if (review?.stage !== 'reviewing') return;
  await runPaneAction($, 'draftChangesRequested', async () => {
    await update(
      $,
      draftReview,
      (current) => current && { ...current, stage: 'redrafting' as const },
    );
    const changes = review.changes.trim();
    const asked = changes === '' ? ', without saying which' : `: ${changes}`;
    await tellAgent(
      $,
      `The user asked for changes to the draft "${review.draft.summary}" in the Jira pane${asked}. Nothing was created. Apply what they asked for, asking them where it is unclear, then ${review.redraft}, changed as they asked.`,
    );
  });
}

/** Drops the draft and tells the agent the user wants no item from it. */
export async function cancelDraft($: EngineInterface): Promise<void> {
  const review = await read($, draftReview);
  if (review === null || review.stage === 'publishing') return;
  await runPaneAction($, 'draftCancelled', async () => {
    await closeDraft($);
    await tellAgent(
      $,
      `The user cancelled ${aboutDraft(review.draft)}. Nothing was created. Do not call create_work_item for it again unless the user asks.`,
    );
  });
}

export async function setDraftChanges($: EngineInterface, changes: string): Promise<void> {
  await update($, draftReview, (current) => current && { ...current, changes });
}

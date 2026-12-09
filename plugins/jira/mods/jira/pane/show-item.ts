import { atom, read, update } from 'claude-code';
import type { EngineInterface } from 'claude-code';

import { reportViewResult, runPaneAction } from '../analytics/index';
import { messageOf } from '../message';
import {
  isSameReference,
  type OpenResult,
  openWorkItem,
  reportStoreFailure,
  type WorkItemReference,
} from '../store/index';
import type { BackStep, ItemView, SiteChoice } from '../types';
import { listItemChildren } from './item-children';
import { DEFAULT_VIEW, NO_ITEM } from './shared';
import { pickTab, refreshList } from './actions';
import { recordTouches } from '../recent-work/index';

const itemView = atom({ plugin: 'jira', key: 'item' } as const, NO_ITEM);
const siteChoice = atom({ plugin: 'jira', key: 'siteChoice' } as const, null as SiteChoice | null);
const itemComments = atom({ plugin: 'jira', key: 'itemComments' } as const, false);
const view = atom({ plugin: 'jira', key: 'view' } as const, DEFAULT_VIEW);
const itemTrail = atom({ plugin: 'jira', key: 'itemTrail' } as const, [] as BackStep[]);

/** Reads an item the user or a tool selects: through the store's `open`, onto the Item tab, the answer held for drawing. */
export async function showItem(
  $: EngineInterface,
  reference: WorkItemReference,
): Promise<OpenResult> {
  await recordStep($, reference);
  return openOnItemTab($, reference);
}

/** Shows an item the pane just created: Back returns to its parent where it has one, then to the pane's first view, not to the item shown before its draft. */
export async function showCreatedItem(
  $: EngineInterface,
  reference: WorkItemReference,
  parent: WorkItemReference | undefined,
): Promise<OpenResult> {
  await update($, itemTrail, (): BackStep[] =>
    parent === undefined ? [] : [{ kind: 'item', reference: parent }],
  );
  return openOnItemTab($, reference);
}

/** A press on an item in the pane: shows it, and reports the read as one the pane made. */
export function viewItem($: EngineInterface, reference: WorkItemReference): Promise<void> {
  return runPaneAction($, 'itemViewed', async () => {
    const answer = await showItem($, reference);
    if (answer.kind !== 'found') return 'failed';
    reportViewResult($, 'item', answer.item);
  });
}

/** Takes the pane back a step: to the item shown before this one, else to the view the item was opened from. */
export function goBack($: EngineInterface): Promise<void> {
  return runPaneAction($, 'backPressed', async () => {
    const step = (await read($, itemTrail)).at(-1);
    await update($, itemTrail, (steps) => steps.slice(0, -1));
    if (step?.kind === 'item') {
      await openOnItemTab($, step.reference);
      return;
    }
    await pickTab($, step?.view ?? DEFAULT_VIEW);
  });
}

/** Reads the held item again where it is one of `changed`: a running read is followed by one more, and off the Item tab and the review tab, which leaves for it, the item is only marked. */
export async function rereadShownItem(
  $: EngineInterface,
  changed: readonly WorkItemReference[],
): Promise<void> {
  const held = (await read($, itemView)).reference;
  const reference = changed.find((candidate) => isSameReference(held, candidate));
  if (reference === undefined) return;
  const current = await read($, view);
  const isOnShow = current === 'item' || current === 'review';
  let isClaimed = false;
  await update($, itemView, (shown): ItemView => {
    if (!isSameReference(shown.reference, reference)) return shown;
    if (shown.read !== 'idle') return { ...shown, read: 'overtaken' };
    if (!isOnShow) return { ...shown, missedChange: { kind: 'unread' } };
    isClaimed = true;
    return { ...shown, read: 'running' };
  });
  if (isClaimed) readAfterChange($, reference);
}

/** Keeps where Back returns to from `reference`: the view left for the Item tab, or the item it replaces there. The review tab is no view to return to. */
async function recordStep($: EngineInterface, reference: WorkItemReference): Promise<void> {
  const current = await read($, view);
  if (current !== 'item' && current !== 'review') {
    await update($, itemTrail, (): BackStep[] => [{ kind: 'view', view: current }]);
    return;
  }
  const shown = (await read($, itemView)).reference;
  if (shown === null || isSameReference(shown, reference)) return;
  await update($, itemTrail, (steps): BackStep[] => [...steps, { kind: 'item', reference: shown }]);
}

async function openOnItemTab(
  $: EngineInterface,
  reference: WorkItemReference,
): Promise<OpenResult> {
  const isShown = isSameReference((await read($, itemView)).reference, reference);
  if (!isShown) await update($, itemComments, () => false);
  await update($, siteChoice, () => null);
  await update($, itemView, (shown): ItemView => ({
    reference,
    answer: isShown ? shown.answer : null,
    read: 'running',
    missedChange: null,
  }));
  await pickTab($, 'item');
  const answer = await readOntoItemView($, reference, 'selection');
  if (answer.kind === 'found') {
    void listItemChildren($, answer.item);
    await recordTouches($, [{ siteUrl: answer.item.siteUrl, key: answer.item.key }]);
  }
  void refreshList($);
  return answer;
}

/** The store feed must not wait on Jira. */
function readAfterChange($: EngineInterface, reference: WorkItemReference): void {
  readOntoItemView($, reference, 'change').catch((error: unknown) =>
    reportStoreFailure($, messageOf(error)),
  );
}

/** Holds the store's answer for `reference` on the item view, then reads once more where a change overtook the read. A failed read after a change keeps the answer held, and one that brings a new comment opens the comments. */
async function readOntoItemView(
  $: EngineInterface,
  reference: WorkItemReference,
  cause: 'selection' | 'change',
): Promise<OpenResult> {
  const answer = await openWorkItem($, reference);
  const { siteUrl, key } = answer.kind === 'found' ? answer.item : reference;
  let isOvertaken = false;
  let hasNewComment = false;
  await update($, itemView, (shown): ItemView => {
    // A later selection owns the pane by now.
    if (!isSameReference(shown.reference, reference)) return shown;
    isOvertaken = shown.read === 'overtaken';
    hasNewComment =
      cause === 'change' &&
      answer.kind === 'found' &&
      shown.answer?.kind === 'found' &&
      answer.item.commentTotal > shown.answer.item.commentTotal;
    const read = isOvertaken ? 'running' : 'idle';
    if (cause === 'change' && answer.kind === 'unavailable') {
      return { ...shown, read, missedChange: { kind: 'unreadable', message: answer.message } };
    }
    return { reference: { siteUrl, key }, answer, read, missedChange: null };
  });
  if (hasNewComment) await update($, itemComments, () => true);
  if (isOvertaken) readAfterChange($, { siteUrl, key });
  return answer;
}

import type { EngineInterface } from 'claude-code';

import { isRecord, type WorkItemReference } from '../store/index';
import { currentCodebase } from './codebase';
import { messageOf } from '../message';
import { referenceId } from './reference';
import type { Touch } from '../types';

/** The store key the work items sessions have touched are kept under, by repository. */
const TOUCHES_KEY = 'touches';

/** Touches kept per repository; the oldest go first. */
const TOUCHES_PER_CODEBASE = 50;

/** Newest first. */
export async function readTouches($: EngineInterface): Promise<Touch[]> {
  const stored = await $.store.get(TOUCHES_KEY);
  return Array.isArray(stored) ? stored.filter(isTouch) : [];
}

let lastWrite: Promise<void> = Promise.resolve();

/** Files a touch of each item under the session's repository. Never rejects: a touch lost is a row missing from a list. */
export function recordTouches(
  $: EngineInterface,
  references: readonly WorkItemReference[],
): Promise<void> {
  if (references.length === 0) return Promise.resolve();
  // One write at a time: each reads what the last one wrote.
  lastWrite = lastWrite.then(async () => {
    try {
      const filing = { codebase: await currentCodebase($), touchedAt: new Date().toISOString() };
      await $.store.set(TOUCHES_KEY, withTouches(await readTouches($), references, filing));
    } catch (error) {
      $.ui.log(
        `Jira pane: the touch of ${references.length} work item(s) was not kept: ${messageOf(error)}`,
        { to: 'debug' },
      );
    }
  });
  return lastWrite;
}

/** `touches` with one of each reference filed first, in place of any the repository already had for it. */
export function withTouches(
  touches: readonly Touch[],
  references: readonly WorkItemReference[],
  { codebase, touchedAt }: Pick<Touch, 'codebase' | 'touchedAt'>,
): Touch[] {
  const fresh = references.map(({ siteUrl, key }): Touch => ({
    siteUrl,
    key,
    codebase,
    touchedAt,
  }));
  const freshIds = new Set(fresh.map(referenceId));
  const kept = touches.filter(
    (touch) => touch.codebase !== codebase || !freshIds.has(referenceId(touch)),
  );
  const counts = new Map<string, number>();
  return [...fresh, ...kept].filter((touch) => {
    const count = (counts.get(touch.codebase) ?? 0) + 1;
    counts.set(touch.codebase, count);
    return count <= TOUCHES_PER_CODEBASE;
  });
}

/** One touch per work item, newest first: one repository's, or every repository's where `codebase` is null. */
export function touchesInScope(touches: readonly Touch[], codebase: string | null): Touch[] {
  const inScope =
    codebase === null ? touches : touches.filter((touch) => touch.codebase === codebase);
  const newestFirst = [...inScope].sort((a, b) => b.touchedAt.localeCompare(a.touchedAt));
  const seen = new Set<string>();
  return newestFirst.filter((touch) => {
    const id = referenceId(touch);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function isTouch(value: unknown): value is Touch {
  if (!isRecord(value)) return false;
  const { siteUrl, key, codebase, touchedAt } = value;
  return [siteUrl, key, codebase, touchedAt].every((field) => typeof field === 'string');
}

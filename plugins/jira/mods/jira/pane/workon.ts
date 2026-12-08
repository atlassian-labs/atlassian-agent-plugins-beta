import { atom, read, update } from 'claude-code';
import type { EngineInterface } from 'claude-code';

import { runPaneAction } from '../analytics/index';
import type { TurnEnding, WorkOn } from '../types';

const workOn = atom({ plugin: 'jira', key: 'workOn' } as const, null as WorkOn | null);
const workingOn = atom({ plugin: 'jira', key: 'workingOn' } as const, null as string | null);
const isTurnRunning = atom({ plugin: 'jira', key: 'isTurnRunning' } as const, false);

export function readWorkOn($: EngineInterface) {
  return read($, workOn);
}

/** True while the turn a press on `key` started runs and no other press is pending. */
export async function isWorkingOn($: EngineInterface, key: string): Promise<boolean> {
  return (await read($, workOn)) === null && (await read($, workingOn)) === key;
}

/** True while a press is being decided, so a second one is ignored, not raced. */
let isPressing = false;

const instruction = (key: string) => `Work on ${key}`;

/** Submit a key whose slot is already marked `sending`, and clear the slot once the call settles. */
function submitKey($: EngineInterface, key: string): Promise<void> {
  return runPaneAction($, 'workOnSent', async () => {
    try {
      await $.prompt.submit({ text: instruction(key), asUser: true });
    } catch {
      $.ui.toast(`Could not send "${instruction(key)}" to the agent.`);
      return 'failed';
    } finally {
      // `submit` resolves as the turn starts; whether it started or failed, nothing is pending.
      await update($, workOn, (held) => (held?.key === key ? null : held));
    }
    await update($, workingOn, () => key);
  });
}

/**
 * The Start with Claude press. An idle session takes the instruction at once. A running turn would
 * not fold a plugin's prompt in, so the key is held here and sent when that turn completes;
 * pressing again before then cancels it. A press while one is being sent, or on the item the
 * running turn was started on, does nothing.
 */
export async function pressWorkOn($: EngineInterface, key: string): Promise<void> {
  // Set before the first await, so two quick presses cannot both read an empty slot.
  if (isPressing) return;
  isPressing = true;
  try {
    const held = await read($, workOn);
    if (held?.stage === 'sending') return;
    if (await isWorkingOn($, key)) return;
    if (held !== null) {
      await runPaneAction($, 'workOnCancelled', async () => {
        await update($, workOn, () => null);
      });
    } else if (await read($, isTurnRunning)) {
      await runPaneAction($, 'workOnQueued', async () => {
        await update($, workOn, () => ({ key, stage: 'queued' }));
      });
    } else {
      await update($, workOn, () => ({ key, stage: 'sending' }));
      await submitKey($, key);
    }
  } finally {
    isPressing = false;
  }
}

export function markTurnRunning($: EngineInterface, running: boolean) {
  return update($, isTurnRunning, () => running);
}

/** Whether the main loop's turn is running, which takes no prompt a plugin submits. */
export function readTurnRunning($: EngineInterface): Promise<boolean> {
  return read($, isTurnRunning);
}

/**
 * The main loop's turn ended: send what was held for it, unless it was cancelled meanwhile.
 * A turn the person stopped drops the held key, since they have just asked the agent to stop.
 */
export async function sendHeld($: EngineInterface, { isAborted }: TurnEnding): Promise<void> {
  await markTurnRunning($, false);
  await update($, workingOn, () => null);
  // The slot is claimed inside one update: a cancel pressed since the key was queued has
  // already emptied it, and must not be overwritten by a read taken before that.
  const claim = { key: null as string | null };
  await update($, workOn, (held) => {
    if (held?.stage !== 'queued') return held;
    claim.key = held.key;
    return isAborted ? null : { key: held.key, stage: 'sending' as const };
  });
  if (claim.key !== null && !isAborted) await submitKey($, claim.key);
}

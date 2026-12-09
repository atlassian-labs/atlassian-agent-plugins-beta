import { atom, update } from 'claude-code';
import type { EngineInterface } from 'claude-code';

import type { HeldMessages, TurnEnding } from '../types';
import { readTurnRunning } from './workon';

const NONE_HELD: HeldMessages = { draft: null, site: null };

const heldMessages = atom({ plugin: 'jira', key: 'heldMessages' } as const, NONE_HELD);

/** Tells the agent what the user chose in the pane, or how it went. A running turn does not take a plugin's prompt in, so the message is held until it ends. */
export async function tellAgent($: EngineInterface, message: string): Promise<void> {
  if (await readTurnRunning($)) {
    await update($, heldMessages, (held) => ({ ...held, draft: message }));
    return;
  }
  await submit($, message);
}

/** As `tellAgent`, for the site the user chose: a turn the user stopped drops it. */
export async function tellAgentSiteChosen($: EngineInterface, message: string): Promise<void> {
  if (await readTurnRunning($)) {
    await update($, heldMessages, (held) => ({ ...held, site: message }));
    return;
  }
  await submit($, message);
}

/** The main loop's turn ended: sends the messages held for it, the site chosen only where the user did not stop the turn. */
export async function sendHeldMessages(
  $: EngineInterface,
  { isAborted }: TurnEnding,
): Promise<void> {
  const held = { ...NONE_HELD };
  await update($, heldMessages, (current) => {
    Object.assign(held, current);
    return NONE_HELD;
  });
  const kept = [held.draft, isAborted ? null : held.site].filter((text) => text !== null);
  if (kept.length > 0) await submit($, kept.join('\n\n'));
}

async function submit($: EngineInterface, message: string): Promise<void> {
  try {
    await $.prompt.submit({ text: message });
  } catch {
    $.ui.toast('Could not tell the agent what you chose in the pane. Tell Claude yourself.');
  }
}

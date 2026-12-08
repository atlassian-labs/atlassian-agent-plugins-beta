import type { EngineInterface } from 'claude-code';

import { runPaneAction, type ActionOutcome } from '../analytics/index';
import { messageOf } from '../message';
import { readTurnRunning } from './workon';

/** One of the Guide's asks: `send` is complete as written; `fill` names a placeholder key the person changes before sending. */
export type Ask = { readonly kind: 'send' | 'fill'; readonly text: string };

/**
 * Sends a complete ask as the person's prompt. A running turn does not take a plugin's prompt
 * in, so then, and for an ask to edit, it goes in the prompt box over the draft instead.
 */
export async function pressAsk($: EngineInterface, ask: Ask): Promise<void> {
  if (ask.kind === 'send' && !(await readTurnRunning($))) {
    await runPaneAction($, 'guideAskSent', () => send($, ask.text));
    return;
  }
  await runPaneAction($, 'guideAskFilled', () => fill($, ask.text));
}

async function send($: EngineInterface, text: string): Promise<ActionOutcome> {
  try {
    await $.prompt.submit({ text, asUser: true });
    return 'done';
  } catch (error) {
    $.ui.toast(
      `Could not send "${text}" to Claude (${messageOf(error)}). Say it in chat yourself.`,
    );
    return 'failed';
  }
}

async function fill($: EngineInterface, text: string): Promise<ActionOutcome> {
  try {
    await $.prompt.fill({ text, mode: 'replace' });
    return 'done';
  } catch (error) {
    $.ui.toast(
      `Could not put "${text}" in the prompt box (${messageOf(error)}). Type it in chat yourself.`,
    );
    return 'failed';
  }
}

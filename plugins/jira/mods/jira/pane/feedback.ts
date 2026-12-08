import { atom, read, update } from 'claude-code';
import type { EngineInterface } from 'claude-code';

import {
  readPluginVersion,
  reportAnalytics,
  runPaneAction,
  type ActionOutcome,
} from '../analytics/index';
import { firstLine, messageOf } from '../message';
import { sessionJiraReader } from '../store/index';
import type { FeedbackForm, FeedbackType } from '../types';
import { openPaneFrom, showTab } from './actions';
import { feedbackRequest } from './feedback-request';
import { NO_FEEDBACK } from './shared';

const feedback = atom({ plugin: 'jira', key: 'feedback' } as const, NO_FEEDBACK);

/** No drawing reads it: one drawn while the person types takes the focus ring off the field for a moment. */
const typed = atom({ plugin: 'jira', key: 'feedbackTyped' } as const, '');

const NO_TEXT = 'Write your feedback first.';

const NO_CONTACT =
  'Your name and email could not be read. Is the Atlassian MCP connector active? Turn off "Atlassian may contact me about this" to send without them, or fix this and retry.';

/** The status a request the session's web-fetch policy refused reads as. */
const FORBIDDEN = 403;

/** How long a send waits for the collector to answer. */
const SEND_TIMEOUT_MS = 10_000;

/** What a ticket carries for a plugin version or a platform that could not be read. */
const UNKNOWN = 'unknown';

/** Opens the pane on the feedback form, which holds `text` where it is not blank and `type` where given, and keeps its own otherwise. */
export async function openFeedbackForm(
  $: EngineInterface,
  { text = '', type, source }: { text?: string; type?: FeedbackType; source: 'command' | 'tool' },
): Promise<void> {
  const given = text.trim();
  if (given !== '') await putFeedbackText($, given);
  if (type !== undefined) await setFeedbackType($, type);
  await openPaneFrom($, source, { paneTab: 'feedback' });
  await showTab($, 'feedback');
}

/** Typing in the field, which the surface draws itself. */
export async function setTypedFeedbackText($: EngineInterface, text: string): Promise<void> {
  await update($, typed, () => text);
  if ((await read($, feedback)).notice === null) return;
  await update($, feedback, (cur) => ({ ...cur, notice: null }));
}

/** Puts what was typed into the form's own text, which the field starts from when its view is drawn again after another. */
export async function commitTypedFeedbackText($: EngineInterface): Promise<void> {
  const text = await read($, typed);
  if ((await read($, feedback)).text === text) return;
  await update($, feedback, (cur) => ({ ...cur, text }));
}

/** Enter where it breaks the line: the engine reads Enter as the field's submit, not a new line. */
export async function breakFeedbackLine($: EngineInterface, text: string): Promise<void> {
  await putFeedbackText($, `${text}\n`);
}

/** A thumb pressed again is taken back. */
export async function setFeedbackSentiment(
  $: EngineInterface,
  sentiment: 'positive' | 'negative',
): Promise<void> {
  await update($, feedback, (cur) => ({
    ...cur,
    sentiment: cur.sentiment === sentiment ? null : sentiment,
  }));
}

export async function setFeedbackType($: EngineInterface, type: FeedbackType): Promise<void> {
  await update($, feedback, (cur) => ({ ...cur, type }));
}

export async function toggleFeedbackContact($: EngineInterface): Promise<void> {
  await update($, feedback, (cur) => ({ ...cur, canContact: !cur.canContact, notice: null }));
}

/** Enter where it sends: the send, of the text as the field submitted it. */
export async function sendFeedbackText($: EngineInterface, text: string): Promise<void> {
  await update($, typed, () => text);
  await sendFeedback($);
}

/** A send clears the text, the thumb and the type and keeps the consent; a failure keeps it all. */
export async function sendFeedback($: EngineInterface): Promise<void> {
  await commitTypedFeedbackText($);
  const form = await read($, feedback);
  if (form.isSending) return;
  if (form.text.trim() === '') {
    await update($, feedback, (cur) => ({ ...cur, notice: { text: NO_TEXT, failed: true } }));
    return;
  }
  await runPaneAction($, 'feedbackSent', () => sendForm($, form));
}

async function sendForm($: EngineInterface, form: FeedbackForm): Promise<ActionOutcome> {
  await update($, feedback, (cur) => ({ ...cur, isSending: true, notice: null }));
  let failure: string | undefined;
  try {
    failure = await postFeedback($, form);
  } catch (error) {
    failure = firstLine(messageOf(error));
  }
  if (failure === undefined) {
    reportSentiment($, form);
    await update($, typed, () => '');
    await update($, feedback, (cur) => ({
      ...cur,
      text: '',
      type: NO_FEEDBACK.type,
      sentiment: null,
      isSending: false,
      notice: { text: 'Feedback sent. Thank you.', failed: false },
    }));
    return 'done';
  }
  await update($, feedback, (cur) => ({
    ...cur,
    isSending: false,
    notice: { text: `Not sent: ${failure}`, failed: true },
  }));
  return 'failed';
}

function reportSentiment($: EngineInterface, { sentiment, type }: FeedbackForm): void {
  if (sentiment === null) return;
  const result = sentiment === 'positive' ? 'up' : 'down';
  reportAnalytics($, { kind: 'feedback-submitted', result, feedbackType: type });
}

/** Draws the field holding `text`, in place of what was typed in it. */
async function putFeedbackText($: EngineInterface, text: string): Promise<void> {
  await update($, typed, () => text);
  await update($, feedback, (cur) => ({ ...cur, text, notice: null }));
}

/** Why the form was not sent, or `undefined` where it was. */
async function postFeedback($: EngineInterface, form: FeedbackForm): Promise<string | undefined> {
  const contact = form.canContact ? await sessionJiraReader($).readSignedInPerson() : null;
  if (contact?.kind === 'failed') {
    $.ui.log(`Jira: the feedback sender's name and email could not be read: ${contact.message}`, {
      to: 'debug',
    });
    return NO_CONTACT;
  }
  const { url, body } = feedbackRequest(form, contact?.person ?? null, {
    pluginVersion: await readPluginVersion($),
    platform: (await $.session.info()).platform ?? UNKNOWN,
  });
  const expiry = new AbortController();
  const response = await Promise.race([
    $.http.fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    $.clock.sleep(SEND_TIMEOUT_MS, { signal: expiry.signal }).catch((error: unknown) => {
      // A wait stopped because the collector answered rejects, and answers nothing.
      if (!expiry.signal.aborted) throw error;
    }),
  ]).finally(() => expiry.abort());
  if (response === undefined) {
    return `The feedback collector could not be reached within ${SEND_TIMEOUT_MS / 1000} seconds. Try again.`;
  }
  if (response.ok) return undefined;
  if (response.status === FORBIDDEN) {
    return `The request to ${new URL(url).host} was refused (HTTP ${FORBIDDEN}). Your organization's web-fetch policy may not allow that host: ask your administrator to allow it.`;
  }
  return `The feedback collector answered HTTP ${response.status}. Try again later.`;
}

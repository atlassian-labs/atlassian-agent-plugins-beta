import { atom, read } from 'claude-code';
import type { EngineInterface, RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import {
  breakFeedbackLine,
  sendFeedback,
  sendFeedbackText,
  setFeedbackSentiment,
  setFeedbackType,
  setTypedFeedbackText,
  toggleFeedbackContact,
} from '../feedback';
import { NO_FEEDBACK } from '../shared';
import { nativeFeedback } from './feedback-native';
import type { FeedbackShown } from './feedback-shown';
import { terminalFeedback } from './feedback-terminal';

const feedback = atom({ plugin: 'jira', key: 'feedback' } as const, NO_FEEDBACK);

/** The feedback form: a thumb up or down, the kind of feedback, one field of free text, and whether to be contacted. */
export async function drawFeedback($: EngineInterface, ctx: ViewContext): Promise<RenderElement> {
  const form = await read($, feedback);
  const shown: FeedbackShown = {
    form,
    thumbs: [
      {
        sentiment: 'positive',
        hotkey: 'g',
        label: '👍 Good',
        isPicked: form.sentiment === 'positive',
        onPress: () => void setFeedbackSentiment($, 'positive'),
      },
      {
        sentiment: 'negative',
        hotkey: 'b',
        label: '👎 Bad',
        isPicked: form.sentiment === 'negative',
        onPress: () => void setFeedbackSentiment($, 'negative'),
      },
    ],
    send: {
      label: form.isSending ? 'Sending…' : 'Send feedback',
      onPress: () => void sendFeedback($),
    },
    onPickType: (type) => void setFeedbackType($, type),
    onInput: (text) => void setTypedFeedbackText($, text),
    // Off the terminal Shift+Enter breaks the line, so there Enter sends.
    onEnter: ctx.isTerminal
      ? (text) => void breakFeedbackLine($, text)
      : (text) => void sendFeedbackText($, text),
    onToggleContact: () => void toggleFeedbackContact($),
  };
  return ctx.isTerminal ? terminalFeedback(ctx, shown) : nativeFeedback(ctx, shown);
}

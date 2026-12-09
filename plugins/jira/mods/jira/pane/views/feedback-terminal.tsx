import type { RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import { FEEDBACK_TYPES } from '../feedback-request';
import {
  CONTACT_LABEL,
  FEEDBACK_HELP,
  TEXT_PLACEHOLDER,
  type FeedbackShown,
} from './feedback-shown';
import { drawFieldBox } from './field-box';

/** The Feedback tab on the terminal: hotkeyed thumbs, the types as a row of typed radio buttons, the text field, a typed checkbox and a bracketed Send. */
export function terminalFeedback(ctx: ViewContext, shown: FeedbackShown): RenderElement {
  const { P, Text, ui } = ctx;
  const { Box, Button, Input } = ui;
  const { form } = shown;
  return (
    <Box flexDirection="column" width="100%" backgroundColor={P.background}>
      <Text bold>Feedback</Text>
      <Text dimColor>{FEEDBACK_HELP}</Text>
      <Box flexDirection="row" marginTop={1} gap={1}>
        {shown.thumbs.map((thumb, place) => (
          <Button
            key={`feedback:${thumb.sentiment}`}
            hotkey={thumb.hotkey}
            plain
            // The form opens with the ring on the first thumb: the rating comes before the comment.
            autoFocus={place === 0 ? true : undefined}
            onPress={thumb.onPress}
          >
            <Text bold={thumb.isPicked} inverse={thumb.isPicked} dimColor={!thumb.isPicked}>
              {` ${thumb.label} `}
            </Text>
          </Button>
        ))}
      </Box>
      <Box flexDirection="row" marginTop={1} gap={1}>
        {FEEDBACK_TYPES.map((type) => (
          <Button key={`feedback:type:${type}`} plain onPress={() => shown.onPickType(type)}>
            <Text bold={form.type === type} dimColor={form.type !== type}>
              {`${form.type === type ? '(•)' : '( )'} ${type}`}
            </Text>
          </Button>
        ))}
      </Box>
      {drawFieldBox(
        ctx,
        <Input
          key="feedback:text"
          placeholder={TEXT_PLACEHOLDER}
          value={form.text}
          submitLabel="new line"
          rows={6}
          onInput={shown.onInput}
          onSubmit={shown.onEnter}
        />,
      )}
      <Box flexDirection="column" marginTop={1}>
        <Button key="feedback:contact" hotkey="c" plain onPress={shown.onToggleContact}>
          <Text color={form.canContact ? P.success : P.dim} bold>
            {`[${form.canContact ? 'x' : ' '}] `}
          </Text>
          <Text>{CONTACT_LABEL}</Text>
        </Button>
      </Box>
      <Box flexDirection="row" marginTop={1} gap={1}>
        <Button key="feedback:send" hotkey="s" plain onPress={shown.send.onPress}>
          <Text color={P.accent} bold>
            {`[ ${shown.send.label} ]`}
          </Text>
        </Button>
      </Box>
      {form.notice !== null && (
        <Box marginTop={1} flexDirection="row">
          <Text color={form.notice.failed ? P.warning : P.success} bold>
            {form.notice.failed ? '⚠ ' : '✓ '}
          </Text>
          <Text color={form.notice.failed ? P.warning : P.success} wrap="wrap">
            {form.notice.text}
          </Text>
        </Box>
      )}
    </Box>
  );
}

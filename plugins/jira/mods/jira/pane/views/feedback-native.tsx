import type { RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import { FEEDBACK_TYPES } from '../feedback-request';
import type { FeedbackType } from '../../types';
import {
  CONTACT_LABEL,
  FEEDBACK_HELP,
  TEXT_PLACEHOLDER,
  type FeedbackShown,
  type Thumb,
} from './feedback-shown';
import {
  PICK_NAME,
  SWITCH_NAME,
  clipEnterControl,
  pickMark,
  pressArea,
  pressableText,
  switchMark,
} from './native-rows';

const TYPE_NAME: Record<FeedbackType, string> = {
  bug: 'Bug',
  comment: 'Comment',
  suggestion: 'Suggestion',
  question: 'Question',
};

const TYPE_OPTIONS = FEEDBACK_TYPES.map((value) => ({ value, label: TYPE_NAME[value] }));

/** The Feedback view off the terminal: a heading, the thumbs each beside a drawn mark, the type as one Select, the text field, then the consent as a switch before its words, the Send, and what the last send said. */
export function nativeFeedback(ctx: ViewContext, shown: FeedbackShown): RenderElement {
  const { P, Text, ui } = ctx;
  const { Box, Button, Select } = ui;
  const { form, send } = shown;
  return (
    // Room under the last thing drawn: the surface cuts its bottom edge where the view ends.
    <Box flexDirection="column" width="100%" paddingBottom="sm">
      <Text size="heading" weight="semibold">
        Feedback
      </Text>
      <Text size="footnote" dimColor>
        {FEEDBACK_HELP}
      </Text>
      <Box flexDirection="row" gap="md" flexWrap="wrap" alignItems="center" marginTop="md">
        {shown.thumbs.map((thumb) => thumbChoice(ctx, thumb))}
      </Box>
      <Box flexDirection="row" marginTop="sm">
        <Select
          key="feedback:type"
          label="Type"
          options={TYPE_OPTIONS}
          value={form.type}
          // The Select answers with one of the `TYPE_OPTIONS` values it was given.
          onSelect={(value) => shown.onPickType(value as FeedbackType)}
        />
      </Box>
      {textField(ctx, shown)}
      {contactRow(ctx, shown)}
      <Box flexDirection="row" marginTop="sm">
        <Button key="feedback:send" label={send.label} onPress={send.onPress} />
      </Box>
      {form.notice !== null && (
        <Box marginTop="sm">
          <Text color={form.notice.failed ? P.warning : P.success} wrap="wrap">
            {`${form.notice.failed ? '⚠' : '✓'} ${form.notice.text}`}
          </Text>
        </Box>
      )}
    </Box>
  );
}

/** One thumb: its mark, ticked once picked, beside its label, and a press over the two. */
function thumbChoice(ctx: ViewContext, thumb: Thumb): RenderElement {
  const { Text } = ctx;
  const state = thumb.isPicked ? 'picked' : 'unpicked';
  const press = {
    key: `feedback:${thumb.sentiment}`,
    label: `${thumb.label}: ${PICK_NAME[state]}`,
    onPress: thumb.onPress,
  };
  const label = <Text weight={thumb.isPicked ? 'semibold' : 'regular'}>{thumb.label}</Text>;
  return (
    <ctx.ui.Box
      key={`thumb:${thumb.sentiment}`}
      flexDirection="row"
      gap="xs"
      alignItems="center"
      flexShrink={0}
      overflow="hidden"
    >
      {pickMark(ctx, state)}
      {pressableText(ctx, press, label)}
      {pressArea(ctx, press)}
    </ctx.ui.Box>
  );
}

/** The text field, with the control the desktop draws beside it out of sight. */
function textField(ctx: ViewContext, { form, onInput, onEnter }: FeedbackShown): RenderElement {
  const { Box, Input } = ctx.ui;
  const field = (
    <Input
      key="feedback:text"
      placeholder={TEXT_PLACEHOLDER}
      value={form.text}
      submitLabel=""
      rows={6}
      onInput={onInput}
      onSubmit={onEnter}
    />
  );
  return (
    <Box flexDirection="column" marginTop="sm">
      {clipEnterControl(ctx, field)}
    </Box>
  );
}

/** The consent: a switch, then its words, and a press over the two. */
function contactRow(ctx: ViewContext, { form, onToggleContact }: FeedbackShown): RenderElement {
  const { Box } = ctx.ui;
  const state = form.canContact ? 'on' : 'off';
  const press = {
    key: 'feedback:contact',
    label: `${CONTACT_LABEL}: ${SWITCH_NAME[state]}`,
    onPress: onToggleContact,
  };
  return (
    <Box
      key="row:contact"
      flexDirection="row"
      gap="sm"
      alignItems="center"
      alignSelf="flex-start"
      marginTop="sm"
      flexShrink={1}
      overflow="hidden"
    >
      {switchMark(ctx, state)}
      {pressableText(ctx, press, <ctx.Text wrap="wrap">{CONTACT_LABEL}</ctx.Text>)}
      {pressArea(ctx, press)}
    </Box>
  );
}

import type { EngineInterface, RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import { approveText, requestTextChanges, setTextChanges } from '../review-text';
import type { TextReview } from '../../types';
import { CHANGES_ROWS, drawFieldBox } from './field-box';

/** Text a tool laid out, as it would be published, with Approve and Request changes. */
export function drawTextReview(
  $: EngineInterface,
  ctx: ViewContext,
  { question, text, changes, stage, approve }: TextReview,
): RenderElement {
  const { P, Text, ui } = ctx;
  const { Box, Button, Input } = ui;

  return (
    <Box flexDirection="column" width="100%" backgroundColor={P.background}>
      <Text bold wrap="wrap">
        {question}
      </Text>
      <Box flexDirection="column" marginTop={1}>
        {ctx.drawMarkdown(text)}
      </Box>
      {drawFieldBox(
        ctx,
        <Input
          key="review:changes-text"
          placeholder="What to change"
          value={changes}
          submitLabel="Request changes"
          rows={CHANGES_ROWS}
          onInput={(typed) => void setTextChanges($, typed)}
          onSubmit={() => void requestTextChanges($)}
        />,
      )}
      <Box flexDirection="row" marginTop={1} gap={2}>
        <Button
          key="review:approve"
          variant="primary"
          autoFocus
          label={stage === 'publishing' ? publishingLabel(approve) : 'Approve'}
          onPress={() => void approveText($)}
        />
        {/* A desktop draws the field's submit as a button of its own. */}
        {ctx.isTerminal && (
          <Button key="review:changes" plain onPress={() => void requestTextChanges($)}>
            <Text dimColor>Request changes</Text>
          </Button>
        )}
      </Box>
    </Box>
  );
}

/** What Approve reads while the write it makes runs; a review that only tells the agent makes none. */
function publishingLabel(approve: TextReview['approve']): string {
  return approve.kind === 'raise' ? 'Raising…' : 'Posting…';
}

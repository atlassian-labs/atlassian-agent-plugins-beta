import type { EngineInterface, RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import { cancelDraft, publishDraft, requestDraftChanges, setDraftChanges } from '../review-draft';
import type { DraftReview, HeldDraft } from '../../types';
import { CHANGES_ROWS, drawFieldBox } from './field-box';

/** A new work item's draft as it would be created, with Publish, Request changes and Cancel. */
export function drawDraftReview(
  $: EngineInterface,
  ctx: ViewContext,
  { draft, changes, stage }: DraftReview,
): RenderElement {
  const { P, Text, ui } = ctx;
  const { Box, Button } = ui;

  return (
    <Box flexDirection="column" width="100%" backgroundColor={P.background}>
      <Text bold>{`Create this work item in ${draft.projectKey}?`}</Text>
      {factsOf(draft).map((fact) => (
        <Text key={`draft:fact:${fact}`} wrap="wrap">
          {fact}
        </Text>
      ))}
      <Box flexDirection="column" marginTop={1}>
        <Text bold wrap="wrap">
          {draft.summary}
        </Text>
        <Box flexDirection="column" marginTop={1}>
          {ctx.drawMarkdown(draft.description)}
        </Box>
      </Box>
      {stage === 'redrafting' ? (
        <Box flexDirection="row" marginTop={1} gap={2}>
          <Text dimColor wrap="wrap">
            Changes requested. Claude is drafting it again…
          </Text>
          <Button key="draft:cancel" label="Cancel" onPress={() => void cancelDraft($)} />
        </Box>
      ) : (
        drawDecision($, ctx, { changes, stage })
      )}
    </Box>
  );
}

/** The field for requested changes over Publish, Request changes and Cancel. */
function drawDecision(
  $: EngineInterface,
  ctx: ViewContext,
  { changes, stage }: Pick<DraftReview, 'changes' | 'stage'>,
): RenderElement {
  const { Text, ui } = ctx;
  const { Box, Button, Input } = ui;
  return (
    <Box flexDirection="column">
      {drawFieldBox(
        ctx,
        <Input
          key="draft:changes-text"
          placeholder="What to change"
          value={changes}
          submitLabel="Request changes"
          rows={CHANGES_ROWS}
          onInput={(text) => void setDraftChanges($, text)}
          onSubmit={() => void requestDraftChanges($)}
        />,
      )}
      <Box flexDirection="row" marginTop={1} gap={2}>
        <Button
          key="draft:publish"
          variant="primary"
          autoFocus
          label={stage === 'publishing' ? 'Publishing…' : 'Publish'}
          onPress={() => void publishDraft($)}
        />
        {/* A desktop draws the field's submit as a button of its own. */}
        {ctx.isTerminal && (
          <Button key="draft:changes" plain onPress={() => void requestDraftChanges($)}>
            <Text dimColor>Request changes</Text>
          </Button>
        )}
        <Button key="draft:cancel" label="Cancel" onPress={() => void cancelDraft($)} />
      </Box>
    </Box>
  );
}

/** The site, work type, parent, each field and each linked item with its status, one line each. */
function factsOf({ siteUrl, workType, parentKey, fields, blocking }: HeldDraft): string[] {
  const fieldLines = Object.entries(fields).map(
    ([name, value]) => `${name}: ${typeof value === 'string' ? value : value.join(', ')}`,
  );
  return [
    `Site: ${new URL(siteUrl).host}`,
    `Work type: ${workType}`,
    ...(parentKey === undefined ? [] : [`Parent: ${parentKey}`]),
    ...fieldLines,
    ...(blocking?.links ?? []).map(
      ({ key, relation, status }) =>
        `${relation === 'blocked-by' ? 'Blocked by' : 'Blocks'} ${key}: ${status}`,
    ),
  ];
}

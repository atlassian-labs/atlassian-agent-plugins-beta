import type { EngineInterface, RenderElement } from 'claude-code';

import type { ViewContext } from '../chrome';
import type { Palette } from '../palette';
import {
  apply,
  askForSpace,
  askForTemplate,
  begin,
  closePreview,
  refreshSetupTab,
  readSetupTab,
  showPreview,
  skip,
} from '../setup-tab';
import { AGENTS_FILE, CONFIG_FILE, STEP_LABEL } from '../../setup/index';
import type {
  SetupStateKind,
  SetupStepName,
  SetupStepView,
  SetupTabRead,
  SetupTabTemplate,
} from '../../types';

type RepositoryRead = Extract<SetupTabRead, { kind: 'repository' }>;

type Tone = 'success' | 'warning' | 'dim';

const STATE_BADGE: Readonly<Record<SetupStateKind, { label: string; tone: Tone }>> = {
  'not-run': { label: 'Not set up', tone: 'dim' },
  declined: { label: 'Declined', tone: 'dim' },
  adopted: { label: 'Set up', tone: 'success' },
  incomplete: { label: 'In progress', tone: 'warning' },
  drifted: { label: 'Needs attention', tone: 'warning' },
  outdated: { label: 'New steps available', tone: 'warning' },
  complete: { label: 'Set up', tone: 'success' },
};

const STEP_PURPOSE: Readonly<Record<SetupStepName, string>> = {
  'agents-md': `Adds a short block to ${AGENTS_FILE} so Claude uses jira-workflows whenever a ticket comes up.`,
  space: `Where new work items go, kept in ${CONFIG_FILE}.`,
};

const TEMPLATE_KIND_LABEL: Readonly<Record<SetupTabTemplate['kind'], string>> = {
  'work-item': 'Work items',
  comment: 'Comments',
  'pull-request': 'Pull requests',
};

const TEMPLATE_KINDS_SHOWN = Object.keys(TEMPLATE_KIND_LABEL) as SetupTabTemplate['kind'][]; // Object.keys widens the record's keys to string.

const INTRO = 'Teach Claude how this repository works with Jira. Each step can be skipped.';

export async function drawSetup($: EngineInterface, ctx: ViewContext): Promise<RenderElement> {
  const { P, Text, ui } = ctx;
  const { Box, Button } = ui;
  const held = await readSetupTab($);
  const action = (key: string, label: string, onPress: () => void) =>
    held.busy ? (
      <Text key={key} dimColor>{`[ ${label} ]`}</Text>
    ) : (
      <Button key={key} plain onPress={onPress}>
        <Text color={P.accent} bold>{`[ ${label} ]`}</Text>
      </Button>
    );
  const shown = held.read;
  const header = (
    <Box flexDirection="row" width="100%">
      <Text bold>Repository setup</Text>
      <Box flexGrow={1} />
      {action('setup:refresh', held.busy ? 'Reading…' : 'Refresh', () => void refreshSetupTab($))}
    </Box>
  );
  const outcome = held.outcome;
  const notice =
    outcome.kind !== 'notice' ? null : (
      <Box marginTop={1} flexDirection="row">
        <Text color={P.warning} bold>
          {'⚠ '}
        </Text>
        <Text color={P.warning} wrap="wrap">
          {outcome.text}
        </Text>
      </Box>
    );
  if (shown.kind !== 'repository') {
    return (
      <Box flexDirection="column" width="100%" backgroundColor={P.background}>
        {header}
        <Box marginTop={1}>
          <Text dimColor wrap="wrap">
            {shown.kind === 'unread'
              ? 'Press Refresh to read this repository’s setup.'
              : 'This session is not in a git repository. Setup applies to one repository.'}
          </Text>
        </Box>
        {notice}
      </Box>
    );
  }
  const badge = STATE_BADGE[shown.state];
  const isStarted = shown.state !== 'not-run' && shown.state !== 'declined';
  const detected = shown.detectedSpace;

  const stepActions = (step: SetupStepView): RenderElement[] => {
    if (!isStarted) return [];
    const actions: RenderElement[] = [];
    if (step.step === 'agents-md') {
      const isWritten = step.state === 'done' && step.file === 'present';
      actions.push(
        action(
          'setup:apply:agents-md',
          isWritten ? 'Rewrite' : 'Write it',
          () => void apply($, 'agents-md', null),
        ),
        action('setup:preview:agents-md', 'Preview', () => void showPreview($)),
      );
    }
    if (step.step === 'space') {
      const current = step.state === 'done' ? step.value : null;
      if (detected !== null && detected !== current) {
        actions.push(
          action('setup:apply:space', `Use ${detected}`, () => void apply($, 'space', detected)),
        );
      }
      actions.push(
        action(
          'setup:space:other',
          current === null ? 'Another space…' : 'Change space…',
          () => void askForSpace($),
        ),
      );
    }
    if (step.state === 'pending') {
      actions.push(action(`setup:skip:${step.step}`, 'Skip', () => void skip($, step.step)));
    }
    return actions;
  };

  return (
    <Box flexDirection="column" width="100%" backgroundColor={P.background}>
      {header}
      <Box flexDirection="row">
        <Text dimColor>{`${shown.name}  `}</Text>
        <Text color={toneColor(P, badge.tone)} bold>{`● ${badge.label}`}</Text>
      </Box>
      <Box marginTop={1}>
        <Text dimColor wrap="wrap">
          {INTRO}
        </Text>
      </Box>

      {!isStarted && (
        <Box flexDirection="column" marginTop={1}>
          <Box flexDirection="row" gap={1}>
            {detected !== null &&
              action(
                'setup:begin:all',
                `Set up everything with ${detected}`,
                () => void begin($, 'all'),
              )}
            {action('setup:begin:steps', 'Go step by step', () => void begin($, 'steps'))}
          </Box>
          {detected !== null && (
            <Text dimColor wrap="wrap">
              {`${detected} was found in this repository’s branch names and commits.`}
            </Text>
          )}
        </Box>
      )}

      {shown.steps.map((step, index) => {
        const mark = stepMark(step);
        const actions = stepActions(step);
        return (
          <Box key={`setup:step:${step.step}`} flexDirection="column" marginTop={1}>
            <Box flexDirection="row" width="100%">
              <Text color={P.accent} bold>{`${index + 1}. ${STEP_LABEL[step.step]}`}</Text>
              <Box flexGrow={1} />
              <Text color={toneColor(P, mark.tone)} bold>{`${mark.glyph} ${mark.label}`}</Text>
            </Box>
            <Box marginLeft={3}>
              <Text dimColor wrap="wrap">
                {STEP_PURPOSE[step.step]}
              </Text>
            </Box>
            {actions.length > 0 && (
              <Box flexDirection="row" gap={1} marginLeft={3}>
                {actions}
              </Box>
            )}
          </Box>
        );
      })}

      {outcome.kind === 'preview' && (
        <Box flexDirection="column" marginTop={1}>
          <Text bold>
            {outcome.placement === 'append'
              ? `Appended to ${outcome.path}`
              : `Replaces the block in ${outcome.path}`}
          </Text>
          <Box
            flexDirection="column"
            borderStyle="round"
            borderColor={P.dim}
            paddingX={1}
            width="100%"
          >
            {outcome.text.split('\n').map((line, index) => (
              <Text
                key={`setup:preview:line:${index}`}
                dimColor={line.startsWith('<!--')}
                wrap="wrap"
              >
                {line === '' ? ' ' : line}
              </Text>
            ))}
          </Box>
          <Box flexDirection="row" gap={1}>
            {action('setup:preview:apply', 'Apply', () => void apply($, 'agents-md', null))}
            {action('setup:preview:close', 'Cancel', () => void closePreview($))}
          </Box>
        </Box>
      )}

      {templatesSection(
        ctx,
        shown,
        action('setup:template:add', 'Add a template…', () => void askForTemplate($)),
      )}

      {summaryLine(ctx, shown)}
      {notice}
    </Box>
  );
}

/** The templates in force, one row a kind, and where each kind's come from. */
function templatesSection(
  ctx: ViewContext,
  shown: RepositoryRead,
  addButton: RenderElement,
): RenderElement {
  const { P, Text, ui } = ctx;
  const { Box } = ui;
  const listed = shown.templates;
  return (
    <Box flexDirection="column" marginTop={1}>
      <Box flexDirection="row" width="100%">
        <Text color={P.accent} bold>
          Templates
        </Text>
        <Box flexGrow={1} />
        {addButton}
      </Box>
      <Box marginLeft={3}>
        <Text dimColor wrap="wrap">
          Shape the tickets, writeback comments and pull request descriptions Claude drafts.
        </Text>
      </Box>
      {listed.kind === 'failed' && (
        <Box marginLeft={3}>
          <Text color={P.warning} wrap="wrap">{`⚠ ${listed.message}`}</Text>
        </Box>
      )}
      {listed.kind === 'read' &&
        TEMPLATE_KINDS_SHOWN.map((kind) => {
          const ofKind = listed.templates.filter((template) => template.kind === kind);
          const isOwn = ofKind.some((template) => template.source === 'repo');
          return (
            <Box key={`setup:templates:${kind}`} flexDirection="row" marginLeft={3}>
              <Box width={15} flexShrink={0}>
                <Text>{TEMPLATE_KIND_LABEL[kind]}</Text>
              </Box>
              <Box flexGrow={1} flexShrink={1}>
                <Text wrap="truncate-end">
                  {ofKind.length === 0 ? '—' : ofKind.map((template) => template.name).join(' · ')}
                </Text>
              </Box>
              <Text color={isOwn ? P.success : P.dim}>{isOwn ? ' This repo' : ' Built-in'}</Text>
            </Box>
          );
        })}
      <Box marginLeft={3}>
        <Text dimColor wrap="wrap">
          {`Your own go in .jira/templates and replace the built-ins of their kind.`}
        </Text>
      </Box>
    </Box>
  );
}

function toneColor(P: Palette, tone: Tone): string {
  if (tone === 'success') return P.success;
  if (tone === 'warning') return P.warning;
  return P.dim;
}

function stepMark(step: SetupStepView): { glyph: string; label: string; tone: Tone } {
  if (step.state === 'pending') return { glyph: '○', label: 'To do', tone: 'dim' };
  if (step.state === 'skipped') return { glyph: '–', label: 'Skipped', tone: 'dim' };
  if (step.file === 'missing') return { glyph: '⚠', label: 'File gone', tone: 'warning' };
  return { glyph: '✓', label: step.value ?? 'Done', tone: 'success' };
}

/** The closing line for where setup stands; none while it is not started or in progress. */
function summaryLine(ctx: ViewContext, shown: RepositoryRead): RenderElement | null {
  const { P, Text, ui } = ctx;
  const { Box } = ui;
  const line = (color: string, text: string) => (
    <Box marginTop={1}>
      <Text color={color} wrap="wrap">
        {text}
      </Text>
    </Box>
  );
  switch (shown.state) {
    case 'complete':
    case 'adopted':
      return line(P.success, `✓ Ready. ${commitHint(shown)} Then try “create a ticket for …”.`);
    case 'drifted':
      return line(P.warning, 'A file setup wrote is gone. Write it again, or skip the step.');
    case 'outdated':
      return line(P.warning, 'Setup has a new step since this repository was set up.');
    default:
      return null;
  }
}

/** The files the done steps wrote, to commit where they are new. */
function commitHint(shown: RepositoryRead): string {
  const isDone = (name: SetupStepName) =>
    shown.steps.some((step) => step.step === name && step.state === 'done');
  const files = [
    ...(isDone('agents-md') ? [AGENTS_FILE] : []),
    ...(isDone('space') ? [CONFIG_FILE] : []),
  ];
  if (files.length === 0) return 'Nothing to commit.';
  return `Commit ${files.join(' and ')} if they are new.`;
}

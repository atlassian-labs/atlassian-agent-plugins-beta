import {
  AGENTS_FILE,
  BLOCK_END,
  BLOCK_START,
  CONFIG_FILE,
  STEP_LABEL,
  STEPS,
  type Changed,
  type Preview,
  type Setup,
  type SetupStop,
  type TakenStep,
} from '../setup/index';
import type { SetupStepName, SetupStepView } from '../types';
import { refused, type Option, type Outcome, type Step } from './outcome';
import { choiceFor, type SetupAction } from './setup-choice';

type Facts = Readonly<Record<string, string>>;

const CALL_AGAIN =
  'Ask the user as plain numbered text, one step per turn, then call set_up_repository with that option\'s `choice` alone, plus `space` where its detail asks for one. "Not now" needs no call.';

export function answerStatus(setup: Setup, notes: Facts): Outcome {
  const { state } = setup.status;
  const facts = { ...notes, ...statusFacts(setup) };
  switch (state.kind) {
    case 'not-run':
      return openingQuestion(setup, facts);
    case 'declined':
      return decision('Setup was declined for this repository earlier. Set it up anyway?', facts, [
        option(setup, {
          label: 'Go through the steps',
          detail: 'Ask each step in turn.',
          action: {
            action: 'begin',
            mode: 'steps',
          },
        }),
      ]);
    case 'incomplete':
      return stepQuestion(setup, state.pending, facts);
    case 'drifted':
      return stepQuestion(setup, state.steps[0], {
        ...facts,
        'files gone': state.steps.join(', '),
      });
    case 'outdated':
      return stepQuestion(setup, state.steps[0], { ...facts, 'new steps': state.steps.join(', ') });
    case 'adopted':
    case 'complete':
      return decision(
        'jira-workflows is set up for this repository. Change a step?',
        facts,
        STEPS.map((step) =>
          option(setup, {
            label: `Change the ${STEP_LABEL[step]}`,
            detail: 'Ask that step again.',
            action: {
              action: 'ask',
              step,
            },
          }),
        ),
      );
  }
}

function openingQuestion(setup: Setup, facts: Facts): Outcome {
  const detected = setup.repository.detectedSpace;
  const options: Option[] = [];
  if (detected !== null) {
    options.push(
      option(setup, {
        label: 'Set up everything',
        detail: `With the detected space ${detected}.`,
        action: {
          action: 'begin',
          mode: 'all',
        },
      }),
    );
  }
  options.push(
    option(setup, {
      label: 'Go through the steps',
      detail: 'One step at a time, each can be skipped.',
      action: {
        action: 'begin',
        mode: 'steps',
      },
    }),
    option(setup, {
      label: 'Never for this repository',
      detail: 'Setup is not offered here again.',
      action: {
        action: 'decline',
      },
    }),
  );
  return decision(
    'Set up jira-workflows for this repository?',
    {
      ...facts,
      writes: `the jira-workflows block in ${AGENTS_FILE}, the default space in ${CONFIG_FILE}`,
    },
    options,
  );
}

export function stepQuestion(setup: Setup, step: SetupStepName, facts: Facts): Outcome {
  const skip = option(setup, {
    label: 'Skip this step',
    detail: 'Write nothing for it.',
    action: { action: 'skip', step },
  });
  if (step === 'agents-md') {
    const question =
      setup.repository.block.kind === 'absent'
        ? `Add the jira-workflows block to ${AGENTS_FILE}?`
        : `Rewrite the jira-workflows block in ${AGENTS_FILE}?`;
    return decision(question, facts, [
      option(setup, {
        label: 'Write it',
        detail: `Writes ${AGENTS_FILE}.`,
        action: { action: 'apply', step, space: null },
      }),
      option(setup, {
        label: 'Show what would change first',
        detail: 'Writes nothing.',
        action: { action: 'preview', step },
      }),
      skip,
    ]);
  }
  const detected = setup.repository.detectedSpace;
  const options: Option[] = [];
  if (detected !== null && detected !== setup.repository.configSpace?.key) {
    options.push(
      option(setup, {
        label: `Use ${detected}`,
        detail: 'Checked in Jira before anything is written.',
        action: {
          action: 'apply',
          step,
          space: detected,
        },
      }),
    );
  }
  options.push(
    option(setup, {
      label: 'Another space',
      detail: 'Ask the user for the key, and send it as "space" with this choice.',
      action: { action: 'apply', step, space: null },
    }),
    skip,
  );
  return decision('Which Jira space should new work items go to by default?', facts, options);
}

export function statusFacts(setup: Setup): Facts {
  const { repository, status } = setup;
  return {
    ...Object.fromEntries(status.steps.map((view) => [view.step, stepState(view)])),
    ...(repository.block.kind === 'malformed'
      ? { markers: `${AGENTS_FILE} has a jira-workflows marker without its pair` }
      : {}),
    ...(repository.configSpace === null
      ? {
          'detected space':
            repository.detectedSpace ?? 'none in branch names or recent commit subjects',
        }
      : {}),
    ...(status.state.kind === 'adopted'
      ? { found: "already set up in the repository's files" }
      : {}),
  };
}

/** A step's state, its value where it has one, and whether its file is gone. */
function stepState(view: SetupStepView): string {
  if (view.state !== 'done') return view.state;
  const value = view.value === null ? '' : `, ${view.value}`;
  const gone = view.file === 'missing' ? ', but its file is gone' : '';
  return `done${value}${gone}`;
}

/** What the steps a call took wrote, and where setup stands after them. */
export function stepsTaken(setup: Setup, change: Changed): Outcome {
  const steps = change.taken.map(stepOf);
  const isPending = setup.status.steps.some((view) => view.state === 'pending');
  if (!isPending) return finished(setup, steps);
  return {
    kind: 'done',
    summary: summaryOf(change, steps),
    facts: {},
    items: [],
    steps,
    caveats: [],
    next: 'Call set_up_repository again with no input for the next step.',
  };
}

function stepOf(taken: TakenStep): Step {
  return {
    name: taken.step,
    status: taken.record.state === 'skipped' ? 'skipped' : 'done',
    ...(taken.files.length === 0 ? {} : { detail: `wrote ${taken.files.join(', ')}` }),
  };
}

function summaryOf(change: Changed, steps: readonly Step[]): string {
  const [taken, ...more] = change.taken;
  const [only] = steps;
  if (taken === undefined || only === undefined) return 'Setup started; nothing was written yet.';
  if (more.length > 0) return `Took ${steps.length} setup steps.`;
  const detail = only.detail === undefined ? '' : `, ${only.detail}`;
  return `${STEP_LABEL[taken.step]}: ${only.status}${detail}.`;
}

function finished(setup: Setup, steps: readonly Step[]): Outcome {
  const { repository } = setup;
  const isDone = (step: SetupStepName) =>
    setup.status.steps.some((view) => view.step === step && view.state === 'done');
  const writesBlock =
    isDone('agents-md') || (isDone('space') && repository.block.kind === 'present');
  const files = [...(writesBlock ? [AGENTS_FILE] : []), ...(isDone('space') ? [CONFIG_FILE] : [])];
  const tryNext =
    repository.configSpace === null ? '"work on <KEY>-123"' : '"create a ticket for …"';
  const facts: Record<string, string> = Object.fromEntries(
    setup.status.steps.map((view) => [view.step, stepState(view)]),
  );
  return {
    kind: 'done',
    summary: 'Setup is complete for this repository.',
    facts,
    items: [],
    steps,
    caveats: [],
    next: [
      "In one message, tell the user each step's outcome",
      files.length === 0
        ? 'that there is nothing to commit'
        : `the files setup wrote, to commit where they are not yet (${files.join(', ')})`,
      `and one thing to try: ${tryNext}.`,
    ].join(', '),
  };
}

export function answerPreview(setup: Setup, change: Preview | SetupStop): Outcome {
  if (change.kind !== 'preview') return stopOutcome(change);
  const { path, text, placement } = change;
  const step = 'agents-md';
  const question =
    placement === 'append'
      ? `Append this block to ${path}?`
      : `Replace the jira-workflows block in ${path} with this?`;
  return {
    kind: 'decide',
    code: 'setup',
    askUser: true,
    question: `${question} Nothing has been written yet.`,
    facts: {},
    shown: text.trimEnd(),
    options: [
      option(setup, {
        label: 'Apply it',
        detail: `Writes ${path}.`,
        action: { action: 'apply', step, space: null },
      }),
      option(setup, {
        label: 'Skip this step',
        detail: 'Write nothing for it.',
        action: { action: 'skip', step },
      }),
    ],
    next: `Show the user the block as it is and ask whether to apply it, then call set_up_repository with that option's \`choice\` alone.`,
  };
}

export function stopOutcome(stop: SetupStop): Outcome {
  if (stop.kind === 'unavailable') {
    return {
      kind: 'unavailable',
      cause: stop.cause,
      message: stop.message,
      steps: stop.taken.map(stepOf),
      next:
        stop.cause === 'connector'
          ? 'Check the Atlassian connector is connected with /mcp, then call set_up_repository again with no input. Or skip the default space step.'
          : 'Tell the user what could not be written and which steps landed, then call set_up_repository again with no input once it is fixed.',
    };
  }
  switch (stop.code) {
    case 'space-needed':
      return refused(
        'invalid',
        stop.message,
        'Ask the user for a space key, then call set_up_repository with it as "space" alone.',
      );
    case 'space-not-found':
      return refused(
        'not-found',
        stop.message,
        'Ask the user for another space key and call set_up_repository with it as "space" alone, or offer to skip the step.',
      );
    case 'config-malformed':
      return refused(
        'conflict',
        stop.message,
        `Ask the user to fix ${CONFIG_FILE} by hand so it is a JSON object, or to delete it, then call set_up_repository with no input again; or offer to skip the step.`,
      );
    case 'managed-block-malformed':
      return refused(
        'conflict',
        stop.message,
        `Ask the user to fix the ${BLOCK_START} and ${BLOCK_END} markers in ${AGENTS_FILE} by hand, then call set_up_repository with no input again; or offer to skip the step.`,
      );
  }
}

function decision(question: string, facts: Facts, options: readonly Option[]): Outcome {
  return {
    kind: 'decide',
    code: 'setup',
    askUser: true,
    question,
    facts,
    shown: null,
    options,
    next: CALL_AGAIN,
  };
}

function option(
  setup: Setup,
  { label, detail, action }: { label: string; detail: string; action: SetupAction },
): Option {
  return {
    label,
    detail,
    choice: choiceFor(setup, action),
  };
}

export function done(summary: string, next: string): Outcome {
  return { kind: 'done', summary, facts: {}, items: [], steps: [], caveats: [], next };
}

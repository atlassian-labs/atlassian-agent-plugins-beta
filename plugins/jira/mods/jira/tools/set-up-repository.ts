import type { EngineInterface } from 'claude-code';

import {
  AGENTS_FILE,
  applyStep,
  beginSetup,
  declineSetup,
  enginePort,
  previewBlock,
  readSetup,
  skipStep,
  type Changed,
  type Setup,
  type SetupPort,
  type SetupStop,
} from '../setup/index';
import { firstLine, messageOf } from '../message';
import { PROJECT_KEY } from '../store/index';
import type { SetupStepName } from '../types';
import { answerTool, CHOICE_INPUT, defineTool, type ToolInput, wrongFlag } from './define-tool';
import { refused, type Outcome, type Refused, type Unavailable } from './outcome';
import { choiceFor, decodeSetupChoice, isStepAsOffered, type SetupChoice } from './setup-choice';
import {
  answerPreview,
  answerStatus,
  done,
  statusFacts,
  stepQuestion,
  stepsTaken,
  stopOutcome,
} from './setup-outcomes';

const OFFER_CHECK = 'check';

export const SET_UP_REPOSITORY = defineTool<never, 'choice' | 'space' | 'offer'>({
  name: 'set_up_repository',
  description:
    "Sets the session's repository up for Jira workflows, one step at a time: a jira-workflows block in AGENTS.md that makes the agent use the jira-workflows skill, and the default Jira space for new work items in .jira/config.json. Call it with no input when the user asks to set up or configure this repository for Jira, or to change one of its steps; each answer says what to ask the user and which `choice` to send back. The Atlassian connector's own tools do not set a repository up.",
  inputs: {},
  optionalInputs: {
    choice: CHOICE_INPUT,
    space:
      'A Jira space key the user named in this conversation, such as PROJ, to make the default space: alone, or with a `choice` that asks for one. Without it, the tool detects a space or asks for one. Pass only a key the user named; never infer one.',
    offer: `"${OFFER_CHECK}" on the first Jira-related request of a session that is not itself a setup request, to learn whether to offer setup. Leave it out otherwise.`,
  },
});

type SetupInput = ToolInput<never, 'choice' | 'space' | 'offer'>;

export function answerSetUpRepository(
  $: EngineInterface,
  given: Readonly<Record<string, unknown>>,
): Promise<{ result: string } | { deny: string }> {
  return answerTool($, SET_UP_REPOSITORY, {
    given,
    run: (input) => setUpRepository(enginePort($), input),
  });
}

/** Answers one call; a file or git failure is the answer, not a throw. */
export function setUpRepository(port: SetupPort, input: SetupInput): Promise<Outcome> {
  return answerSetup(port, input).catch(unreachedRepository);
}

async function answerSetup(port: SetupPort, input: SetupInput): Promise<Outcome> {
  if (input.offer !== undefined) {
    return input.offer.trim() === OFFER_CHECK
      ? answerOffer(port)
      : wrongFlag('offer', input.offer, OFFER_CHECK);
  }
  const setup = await readSetup(port);
  if (setup === null) return NOT_A_REPOSITORY;
  if (input.choice === undefined) {
    if (input.space === undefined) return answerStatus(setup, {});
    const space = spaceKey(input.space);
    if (typeof space !== 'string') return space;
    return afterChange(port, await applyStep(port, setup, { step: 'space', key: space }));
  }
  const chosen = decodeSetupChoice(input.choice);
  if (chosen === undefined) return NOT_OFFERED;
  if (chosen.stateWas !== setup.status.state.kind || !isStepAsOffered(setup, chosen)) {
    return answerStatus(setup, {
      changed: `setup changed since that option was offered; it is now ${setup.status.state.kind}`,
    });
  }
  return answerChoice(port, setup, { chosen, space: input.space });
}

async function answerOffer(port: SetupPort): Promise<Outcome> {
  const silent = done('No setup offer is due.', 'Say nothing about setup.');
  const setup = await readSetup(port);
  if (setup === null || setup.status.state.kind !== 'not-run') return silent;
  if (!(await port.claimOffer())) return silent;
  const decline = choiceFor(setup, { action: 'decline' });
  return done(
    'This repository is not set up for Jira workflows.',
    [
      `In one short sentence, offer to set it up: a jira-workflows block in ${AGENTS_FILE} and a default Jira space. Ask whether to set up now, never, or not now.`,
      "Handle the user's request in the same turn; do not wait for the answer.",
      `On yes, call this tool with no input. On never, call it with choice "${decline}". Otherwise call nothing.`,
    ].join(' '),
  );
}

const NOT_A_REPOSITORY = refused(
  'invalid',
  'The session is not in a git repository, so there is no repository to set up. Nothing was written.',
  'Start a session in the repository to set up, then call it again.',
);

/** The named key, upper-cased. */
function spaceKey(given: string): string | Refused {
  const key = given.trim().toUpperCase();
  if (PROJECT_KEY.test(key)) return key;
  return refused(
    'invalid',
    `"space" was "${given}", not a Jira space key: letters, digits and _, starting with a letter.`,
    'Ask the user for the space key, then call set_up_repository with it as "space" alone.',
  );
}

async function afterChange(port: SetupPort, change: Changed | SetupStop): Promise<Outcome> {
  if (change.kind !== 'changed') return stopOutcome(change);
  const setup = await readSetup(port);
  if (setup === null) return NOT_A_REPOSITORY;
  return stepsTaken(setup, change);
}

const NOT_OFFERED = refused(
  'invalid',
  'That `choice` is not one set_up_repository offered.',
  'Call set_up_repository with no input, then answer the decision it gives with one of its options.',
);

async function answerChoice(
  port: SetupPort,
  setup: Setup,
  { chosen, space }: { chosen: SetupChoice; space: string | undefined },
): Promise<Outcome> {
  switch (chosen.action) {
    case 'begin':
      return afterChange(port, await beginSetup(port, setup, chosen.mode));
    case 'ask':
      return stepQuestion(setup, chosen.step, statusFacts(setup));
    case 'preview':
      return answerPreview(setup, previewBlock(setup));
    case 'apply': {
      const key = chosen.space ?? namedKey(chosen.step, space);
      if (typeof key !== 'string' && key !== null) return key;
      return afterChange(port, await applyStep(port, setup, { step: chosen.step, key }));
    }
    case 'skip':
      return afterChange(port, await skipStep(port, setup, chosen.step));
    case 'decline':
      await declineSetup(port, setup);
      return done(
        'Setup will not be offered for this repository again.',
        'Tell the user, and that saying "set up this repo" still sets it up.',
      );
  }
}

/** The key the user named for the space step; `null` for another step or where none was named. */
function namedKey(step: SetupStepName, space: string | undefined): string | null | Refused {
  if (step !== 'space' || space === undefined) return null;
  return spaceKey(space);
}

/** A file or git failure, as the tool's answer. */
function unreachedRepository(error: unknown): Unavailable {
  return {
    kind: 'unavailable',
    cause: 'dependency',
    message: `Setup could not read or write the repository: ${firstLine(messageOf(error))}`,
    steps: [],
    next: 'Tell the user, then call set_up_repository again with no input to see what was written.',
  };
}

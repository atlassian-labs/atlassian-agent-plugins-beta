import { BEGIN_MODES, isStepName, SETUP_STATES, type BeginMode, type Setup } from '../setup/index';
import { PROJECT_KEY } from '../store/index';
import type { SetupStateKind, SetupStepName, SetupStepView } from '../types';

/** What an option of a setup decision stands for. */
export type SetupAction =
  | { readonly action: 'begin'; readonly mode: BeginMode }
  | { readonly action: 'ask'; readonly step: SetupStepName }
  | { readonly action: 'preview'; readonly step: 'agents-md' }
  | { readonly action: 'apply'; readonly step: SetupStepName; readonly space: string | null }
  | { readonly action: 'skip'; readonly step: SetupStepName }
  | { readonly action: 'decline' };

/** An option's action, and the setup state and the acted-on step's state it was offered against. */
export type SetupChoice = SetupAction & {
  readonly stateWas: SetupStateKind;
  readonly stepWas: string;
};

const PREFIX = 'setup';
const SEPARATOR = '/';
const NONE = '-';
const STEP_PART = ':';

/** The token of an option offered against `setup` as it stands. */
export function choiceFor(setup: Setup, action: SetupAction): string {
  const step = 'step' in action ? action.step : null;
  const view = setup.status.steps.find((candidate) => candidate.step === step);
  return encodeSetupChoice({
    ...action,
    stateWas: setup.status.state.kind,
    stepWas: stepSignature(view),
  });
}

/** Whether the step a choice acts on is as it was when the choice was offered. */
export function isStepAsOffered(setup: Setup, choice: SetupChoice): boolean {
  const step = 'step' in choice ? choice.step : null;
  const view = setup.status.steps.find((candidate) => candidate.step === step);
  return stepSignature(view) === choice.stepWas;
}

function stepSignature(view: SetupStepView | undefined): string {
  if (view === undefined) return NONE;
  if (view.state !== 'done') return view.state;
  return ['done', view.value ?? NONE, view.file].join(STEP_PART);
}

function encodeSetupChoice(choice: SetupChoice): string {
  const step = 'step' in choice ? choice.step : NONE;
  return [PREFIX, choice.action, step, detailOf(choice), choice.stateWas, choice.stepWas].join(
    SEPARATOR,
  );
}

/** The mode a begin carries, or the space an apply carries. */
function detailOf(choice: SetupChoice): string {
  if ('mode' in choice) return choice.mode;
  if ('space' in choice) return choice.space ?? NONE;
  return NONE;
}

/** Undefined for text that `encodeSetupChoice` did not write. */
export function decodeSetupChoice(token: string): SetupChoice | undefined {
  const [prefix, action, step, detail, stateWas, stepWas, ...rest] = token.trim().split(SEPARATOR);
  const state = SETUP_STATES.find((known) => known === stateWas);
  if (prefix !== PREFIX || rest.length > 0 || state === undefined || stepWas === undefined) {
    return undefined;
  }
  const offered = { stateWas: state, stepWas };
  if (action === 'decline') return { action, ...offered };
  if (action === 'begin') {
    const mode = BEGIN_MODES.find((known) => known === detail);
    return mode === undefined ? undefined : { action, mode, ...offered };
  }
  if (!isStepName(step)) return undefined;
  if (action === 'preview') {
    return step === 'agents-md' ? { action, step, ...offered } : undefined;
  }
  if (action === 'ask' || action === 'skip') {
    return { action, step, ...offered };
  }
  if (action !== 'apply' || detail === undefined) return undefined;
  if (detail === NONE) return { action, step, space: null, ...offered };
  return PROJECT_KEY.test(detail) ? { action, step, space: detail, ...offered } : undefined;
}

import { stepRecord, type SetupRecord, type StepRecord, type StepRecords } from './record';
import type { Repository } from './repository';
import type { SetupStateKind, SetupStepName, SetupStepView } from '../types';
import { STEPS } from './steps';

/** Every setup state; the contract's `SetupStateKind` is checked against it. */
export const SETUP_STATES = [
  'not-run',
  'declined',
  'adopted',
  'incomplete',
  'drifted',
  'outdated',
  'complete',
] as const satisfies readonly SetupStateKind[];

export type SetupState =
  | { readonly kind: 'not-run' }
  | { readonly kind: 'declined' }
  /** Nothing was recorded, but the repository's files hold what setup writes. */
  | { readonly kind: 'adopted' }
  | { readonly kind: 'incomplete'; readonly pending: SetupStepName }
  /** Done steps whose file is gone from the repository. */
  | { readonly kind: 'drifted'; readonly steps: StepList }
  /** Steps added since the repository's setup completed. */
  | { readonly kind: 'outdated'; readonly steps: StepList }
  | { readonly kind: 'complete' };

/** At least one step. */
type StepList = readonly [SetupStepName, ...SetupStepName[]];

export interface SetupStatus {
  readonly state: SetupState;
  readonly steps: readonly SetupStepView[];
  /** What was decided: the stored record, or for an adopted repository the record its files make. */
  readonly record: SetupRecord | null;
}

/** The repository's setup state, from what was decided and what its files hold. */
export function computeStatus(stored: SetupRecord | null, repository: Repository): SetupStatus {
  if (stored === null && STEPS.some((step) => hasEvidence(step, repository))) {
    const record: SetupRecord = { status: 'completed', steps: foundSteps(repository) };
    return { state: { kind: 'adopted' }, steps: stepViews(record, repository), record };
  }
  const steps = stepViews(stored, repository);
  return { state: stateOf(stored, steps), steps, record: stored };
}

function stateOf(record: SetupRecord | null, steps: readonly SetupStepView[]): SetupState {
  if (record === null) return { kind: 'not-run' };
  if (record.status === 'declined') return { kind: 'declined' };
  const [drifted, ...moreDrifted] = steps
    .filter((view) => view.state === 'done' && view.file === 'missing')
    .map((view) => view.step);
  if (drifted !== undefined) return { kind: 'drifted', steps: [drifted, ...moreDrifted] };
  if (record.status === 'started') {
    const pending = steps.find((view) => view.state === 'pending');
    if (pending !== undefined) return { kind: 'incomplete', pending: pending.step };
  }
  const [added, ...moreAdded] = STEPS.filter((step) => record.steps[step] === undefined);
  if (added !== undefined) return { kind: 'outdated', steps: [added, ...moreAdded] };
  return { kind: 'complete' };
}

function stepViews(record: SetupRecord | null, repository: Repository): SetupStepView[] {
  return STEPS.map((step) => {
    const decided = stepRecord(record, step);
    if (decided.state !== 'done') return { step, state: decided.state };
    const file = hasEvidence(step, repository) ? 'present' : 'missing';
    return { step, state: 'done', value: decided.value, file };
  });
}

/** Whether the repository's files hold what the step writes. */
function hasEvidence(step: SetupStepName, repository: Repository): boolean {
  switch (step) {
    case 'agents-md':
      return repository.block.kind === 'present';
    case 'space':
      return repository.configSpace !== null;
  }
}

/** Each step done where its file is there, skipped where not. */
function foundSteps(repository: Repository): StepRecords {
  const steps: Partial<Record<SetupStepName, StepRecord>> = {};
  for (const step of STEPS) {
    if (!hasEvidence(step, repository)) {
      steps[step] = { state: 'skipped' };
      continue;
    }
    const value = step === 'space' ? (repository.configSpace?.key ?? null) : null;
    steps[step] = { state: 'done', value };
  }
  return steps;
}

import type { SetupStepName } from '../types';

/** The setup steps, in the order they are taken; a step added later makes a completed record outdated. */
export const STEPS = ['agents-md', 'space'] as const satisfies readonly SetupStepName[];

export const STEP_LABEL: Readonly<Record<SetupStepName, string>> = {
  'agents-md': 'AGENTS.md block',
  space: 'Default space',
};

export function isStepName(value: unknown): value is SetupStepName {
  return STEPS.some((step) => step === value);
}

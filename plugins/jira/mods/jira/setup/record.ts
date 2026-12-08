import { isStepName } from './steps';
import type { SetupStepName } from '../types';

/** What was decided for one step. */
export type StepRecord =
  | { readonly state: 'pending' }
  | { readonly state: 'done'; readonly value: string | null }
  | { readonly state: 'skipped' };

export type StepRecords = Readonly<Partial<Record<SetupStepName, StepRecord>>>;

/** What was decided for one repository, kept in the plugin store across sessions. */
export type SetupRecord =
  | { readonly status: 'declined' }
  | { readonly status: 'started' | 'completed'; readonly steps: StepRecords };

const PENDING: StepRecord = { state: 'pending' };

/** A step's record, pending where none was taken. */
export function stepEntry(steps: StepRecords, step: SetupStepName): StepRecord {
  return steps[step] ?? PENDING;
}

/** The steps a record holds; none for no record or a declined one. */
export function recordSteps(record: SetupRecord | null): StepRecords {
  return record === null || record.status === 'declined' ? {} : record.steps;
}

export function stepRecord(record: SetupRecord | null, step: SetupStepName): StepRecord {
  return stepEntry(recordSteps(record), step);
}

/** The store value as read back, checked; `null` where none or unreadable. */
export function parseRecord(value: unknown): SetupRecord | null {
  if (typeof value !== 'object' || value === null) return null;
  // Checked to be a non-null object just above.
  const { status, steps } = value as Record<string, unknown>;
  if (status === 'declined') return { status };
  if (status !== 'started' && status !== 'completed') return null;
  if (typeof steps !== 'object' || steps === null) return null;
  const parsed: Partial<Record<SetupStepName, StepRecord>> = {};
  // Checked to be a non-null object just above.
  for (const [step, entry] of Object.entries(steps as Record<string, unknown>)) {
    const parsedEntry = parseStepRecord(entry);
    if (parsedEntry === null) return null;
    if (isStepName(step)) parsed[step] = parsedEntry;
  }
  return { status, steps: parsed };
}

function parseStepRecord(value: unknown): StepRecord | null {
  if (typeof value !== 'object' || value === null) return null;
  // Checked to be a non-null object just above.
  const { state, value: stepValue } = value as Record<string, unknown>;
  if (state === 'pending' || state === 'skipped') return { state };
  if (state !== 'done') return null;
  if (stepValue !== null && typeof stepValue !== 'string') return null;
  return { state, value: stepValue };
}

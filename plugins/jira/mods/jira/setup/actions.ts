import { firstLine, messageOf } from '../message';
import { AGENTS_FILE, renderBlock, withBlock, type DefaultSpace } from './agents-md';
import { CONFIG_FILE, withConfigSpace } from './config';
import type { SetupPort } from './port';
import type { Setup } from './read-setup';
import { recordSteps, stepEntry, stepRecord, type SetupRecord, type StepRecord } from './record';
import { STEPS } from './steps';
import type { SetupStepName } from '../types';

/** The steps an action took. */
export interface Changed {
  readonly kind: 'changed';
  readonly taken: readonly TakenStep[];
}

/** The block applying the AGENTS.md step would write. */
export interface Preview {
  readonly kind: 'preview';
  readonly path: string;
  readonly text: string;
  /** Whether the block goes on the end of the file or in place of the one there. */
  readonly placement: 'append' | 'replace';
}

/** Why an action wrote nothing. */
export type SetupStop =
  | { readonly kind: 'refused'; readonly code: RefusalCode; readonly message: string }
  | {
      readonly kind: 'unavailable';
      readonly cause: 'connector' | 'dependency';
      readonly message: string;
      /** The steps that landed before the failure. */
      readonly taken: readonly TakenStep[];
    };

type RefusalCode =
  'space-needed' | 'space-not-found' | 'managed-block-malformed' | 'config-malformed';

export interface TakenStep {
  readonly step: SetupStepName;
  readonly record: StepRecord;
  /** The repository files the step wrote, relative to its top level. */
  readonly files: readonly string[];
}

export const BEGIN_MODES = ['all', 'steps'] as const;

export type BeginMode = (typeof BEGIN_MODES)[number];

/** One step to take, with the space key the space step checks; `null` for none. */
interface StepRequest {
  readonly step: SetupStepName;
  readonly key: string | null;
}

/** Starts setup; `all` checks every pending step before writing any. */
export async function beginSetup(
  port: SetupPort,
  setup: Setup,
  mode: BeginMode,
): Promise<Changed | SetupStop> {
  const { repository } = setup;
  const started: SetupRecord = { status: 'started', steps: recordSteps(setup.status.record) };
  if (mode === 'steps') {
    await port.writeRecord(repository.root, started);
    return { kind: 'changed', taken: [] };
  }
  const pending = STEPS.filter((step) => stepRecord(started, step).state === 'pending');
  const agentsPending = pending.includes('agents-md');
  if (agentsPending && repository.block.kind === 'malformed') return MALFORMED;
  let found: DefaultSpace | null = null;
  if (pending.includes('space')) {
    if (repository.config.kind === 'malformed') return CONFIG_MALFORMED;
    if (repository.detectedSpace === null) return NO_DETECTED_SPACE;
    const lookup = await findSpace(port, repository.detectedSpace);
    if ('kind' in lookup) return lookup;
    found = lookup;
  }
  const planned: PlannedStep[] = [];
  if (agentsPending) {
    const space = found ?? repository.configSpace;
    planned.push({
      step: 'agents-md',
      writes: [agentsWrite(repository.agentsText, space)],
      value: null,
    });
  }
  if (found !== null)
    planned.push({ step: 'space', writes: configWrites(setup, found), value: found.key });
  const taken: TakenStep[] = [];
  let record: SetupRecord = started;
  for (const { step, writes, value } of planned) {
    try {
      await writeFiles(port, repository.root, writes);
      const entry: StepRecord = { state: 'done', value };
      record = withStep(record, step, entry);
      await port.writeRecord(repository.root, record);
      taken.push({ step, record: entry, files: writes.map((write) => write.path) });
    } catch (error) {
      return notWritten(step, error, taken);
    }
  }
  if (taken.length === 0) await port.writeRecord(repository.root, record);
  return { kind: 'changed', taken };
}

/** Writes what `step` sets up; the space step checks `key` through the connector first. */
export async function applyStep(
  port: SetupPort,
  setup: Setup,
  request: StepRequest,
): Promise<Changed | SetupStop> {
  const { step } = request;
  const planned = await plan(port, setup, request);
  if (planned.kind !== 'planned') return planned;
  const record: StepRecord = { state: 'done', value: planned.value };
  try {
    await writeFiles(port, setup.repository.root, planned.writes);
    await port.writeRecord(setup.repository.root, withStep(setup.status.record, step, record));
  } catch (error) {
    return notWritten(step, error, []);
  }
  const files = planned.writes.map((write) => write.path);
  return { kind: 'changed', taken: [{ step, record, files }] };
}

/** The jira-workflows block applying the AGENTS.md step would write, writing nothing. */
export function previewBlock(setup: Setup): Preview | SetupStop {
  const { repository } = setup;
  if (repository.block.kind === 'malformed') return MALFORMED;
  return {
    kind: 'preview',
    path: AGENTS_FILE,
    text: renderBlock(repository.configSpace),
    placement: repository.block.kind === 'present' ? 'replace' : 'append',
  };
}

export async function skipStep(
  port: SetupPort,
  setup: Setup,
  step: SetupStepName,
): Promise<Changed> {
  const record: StepRecord = { state: 'skipped' };
  await port.writeRecord(setup.repository.root, withStep(setup.status.record, step, record));
  return { kind: 'changed', taken: [{ step, record, files: [] }] };
}

export async function declineSetup(port: SetupPort, setup: Setup): Promise<void> {
  await port.writeRecord(setup.repository.root, { status: 'declined' });
}

interface FileWrite {
  readonly path: string;
  readonly text: string;
}

interface PlannedStep {
  readonly step: SetupStepName;
  readonly writes: readonly FileWrite[];
  readonly value: string | null;
}

type Plan =
  | {
      readonly kind: 'planned';
      readonly writes: readonly FileWrite[];
      readonly value: string | null;
    }
  | SetupStop;

/** The files `step` would write and the value it records. */
async function plan(port: SetupPort, setup: Setup, { step, key }: StepRequest): Promise<Plan> {
  const { repository } = setup;
  if (step === 'agents-md') {
    if (repository.block.kind === 'malformed') return MALFORMED;
    const writes = [agentsWrite(repository.agentsText, repository.configSpace)];
    return { kind: 'planned', writes, value: null };
  }
  if (key === null) {
    return {
      kind: 'refused',
      code: 'space-needed',
      message: 'The default space step needs a space key.',
    };
  }
  if (repository.config.kind === 'malformed') return CONFIG_MALFORMED;
  const found = await findSpace(port, key);
  if ('kind' in found) return found;
  const writes = configWrites(setup, found);
  return { kind: 'planned', writes, value: found.key };
}

function agentsWrite(agentsText: string | null, space: DefaultSpace | null): FileWrite {
  return { path: AGENTS_FILE, text: withBlock(agentsText, space) };
}

/** The config naming `space`, and the block naming it too where the block is there, so the agent sees it. */
function configWrites(setup: Setup, space: DefaultSpace): FileWrite[] {
  const { repository } = setup;
  const config: FileWrite = {
    path: CONFIG_FILE,
    text: withConfigSpace(repository.config, space),
  };
  if (repository.block.kind !== 'present') return [config];
  return [config, agentsWrite(repository.agentsText, space)];
}

const NO_DETECTED_SPACE: SetupStop = {
  kind: 'refused',
  code: 'space-needed',
  message: 'No space key was detected to set everything up with. Nothing was written.',
};

const CONFIG_MALFORMED: SetupStop = {
  kind: 'refused',
  code: 'config-malformed',
  message: `${CONFIG_FILE} is not a JSON object, so setup cannot set the space without losing what it holds. Nothing was written.`,
};

const MALFORMED: SetupStop = {
  kind: 'refused',
  code: 'managed-block-malformed',
  message: `${AGENTS_FILE} has a jira-workflows start or end marker without its pair, so setup cannot tell which lines are its own. Nothing was written.`,
};

async function findSpace(port: SetupPort, key: string): Promise<DefaultSpace | SetupStop> {
  const lookup = await port.lookUpSpace(key);
  switch (lookup.kind) {
    case 'found':
      return { key, site: lookup.site };
    case 'not-found':
      return {
        kind: 'refused',
        code: 'space-not-found',
        message: `No Jira space ${key} is visible to the user. ${lookup.answers.join(' ')} Nothing was written.`,
      };
    case 'failed':
      return {
        kind: 'unavailable',
        cause: 'connector',
        message: `${key} could not be checked in Jira, so nothing was written. The read failed with: ${firstLine(lookup.message)}`,
        taken: [],
      };
  }
}

/** The record with `step` set, completed once no step is left pending. */
function withStep(record: SetupRecord | null, step: SetupStepName, entry: StepRecord): SetupRecord {
  const steps = { ...recordSteps(record), [step]: entry };
  const pending = STEPS.some((name) => stepEntry(steps, name).state === 'pending');
  return { status: pending ? 'started' : 'completed', steps };
}

async function writeFiles(
  port: SetupPort,
  root: string,
  writes: readonly FileWrite[],
): Promise<void> {
  for (const write of writes) await port.writeText(`${root}/${write.path}`, write.text);
}

/** A write that failed, with the steps that landed before it. */
function notWritten(step: SetupStepName, error: unknown, taken: readonly TakenStep[]): SetupStop {
  return {
    kind: 'unavailable',
    cause: 'dependency',
    message: `The ${step} step could not be written: ${firstLine(messageOf(error))}`,
    taken,
  };
}

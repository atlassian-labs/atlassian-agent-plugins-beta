import type { GateEvaluation } from './gate-evaluation.js';
import { type GateFiles, readFreshGateValues, writeGateValues } from './gate-snapshot.js';
import { type GateValues, resolveGate } from './gate-values.js';

export type AccountRead = { kind: 'read'; accountId: string } | { kind: 'failed'; message: string };

export type GateRead = { kind: 'read'; values: GateValues } | { kind: 'failed'; message: string };

export interface GateDependencies {
  files: GateFiles;
  clock: () => Date;
  snapshotPath: string;
  /** Called only where no fresh snapshot answers. */
  readAccount(): Promise<AccountRead>;
  readGates(accountId: string): Promise<GateRead>;
  /** Told why a gate fell back to off or its snapshot was skipped, with the error where one was thrown. */
  report(message: string, error?: unknown): void;
}

export async function evaluateGate(
  dependencies: GateDependencies,
  name: string,
): Promise<GateEvaluation> {
  const { files, clock, snapshotPath, report } = dependencies;
  const now = clock();
  const stored = await storedValues(dependencies, now);
  if (stored !== undefined) return evaluation(stored, name, 'snapshot');

  const account = await dependencies.readAccount();
  if (account.kind === 'failed') {
    report(`Feature gate ${name} is off: ${account.message}`);
    return { isEnabled: false, source: 'default', reason: 'no-account' };
  }

  const read = await dependencies.readGates(account.accountId);
  if (read.kind === 'failed') {
    report(`Feature gate ${name} is off: ${read.message}`);
    return { isEnabled: false, source: 'default', reason: 'unavailable' };
  }

  try {
    await writeGateValues(files, snapshotPath, { fetchedAt: now, values: read.values });
  } catch (error) {
    report(
      `The feature gate snapshot at ${snapshotPath} could not be written, so the next check reads the flag service again.`,
      error,
    );
  }
  return evaluation(read.values, name, 'network');
}

async function storedValues(
  { files, snapshotPath, report }: GateDependencies,
  now: Date,
): Promise<GateValues | undefined> {
  try {
    return await readFreshGateValues(files, snapshotPath, now);
  } catch (error) {
    report(
      `The feature gate snapshot at ${snapshotPath} could not be read, so the flag service is read instead.`,
      error,
    );
    return undefined;
  }
}

function evaluation(
  values: GateValues,
  name: string,
  source: 'snapshot' | 'network',
): GateEvaluation {
  const resolution = resolveGate(values, name);
  if (resolution.kind === 'absent')
    return { isEnabled: false, source: 'default', reason: 'absent' };
  return { isEnabled: resolution.isEnabled, source, reason: 'assigned' };
}

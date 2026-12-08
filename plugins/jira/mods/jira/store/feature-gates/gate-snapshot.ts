import { decodeEnvelope, encodeEnvelope } from '../work-item/files/file-envelope.js';
import type { StoreFiles } from '../work-item/files/store-files.js';
import { isRecord } from '../work-item/is-record.js';
import type { GateValues } from './gate-values.js';
import { parseGateValues } from './parse-gate-values.js';

/** A snapshot this old is read again from the flag service. */
const SNAPSHOT_LIFETIME_MS = 60 * 60 * 1000;

export type GateFiles = Pick<StoreFiles, 'read' | 'write'>;

/** Undefined where the file at `path` is missing, unreadable, or not younger than its lifetime at `now`. */
export async function readFreshGateValues(
  files: GateFiles,
  path: string,
  now: Date,
): Promise<GateValues | undefined> {
  const text = await files.read(path);
  const stored = text === undefined ? undefined : decodeEnvelope(text);
  if (!isRecord(stored) || typeof stored.fetchedAt !== 'string') return undefined;
  const age = now.getTime() - Date.parse(stored.fetchedAt);
  // A snapshot dated after `now`, or with no readable date, is not trusted.
  if (!(age >= 0 && age < SNAPSHOT_LIFETIME_MS)) return undefined;
  return parseGateValues(stored.values);
}

export function writeGateValues(
  files: GateFiles,
  path: string,
  snapshot: { fetchedAt: Date; values: GateValues },
): Promise<void> {
  return files.write(
    path,
    encodeEnvelope({ fetchedAt: snapshot.fetchedAt.toISOString(), values: snapshot.values }),
  );
}

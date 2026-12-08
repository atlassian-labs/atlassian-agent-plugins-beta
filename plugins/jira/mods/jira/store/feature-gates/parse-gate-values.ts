import { isRecord } from '../work-item/is-record.js';
import type { GateValues } from './gate-values.js';

/** Undefined where `value` is not a stored set of gates. */
export function parseGateValues(value: unknown): GateValues | undefined {
  if (!isRecord(value) || !isRecord(value.gates)) return undefined;
  const { nameHash } = value;
  if (nameHash !== 'none' && nameHash !== 'djb2') return undefined;
  return { nameHash, gates: booleansOf(value.gates) };
}

/** Undefined where the flag service's answer holds no gates this store can read. A gate with no boolean value is left out. */
export function parseGateResponse(text: string): GateValues | undefined {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(body) || !isRecord(body.experimentValues)) return undefined;
  const { hash_used: nameHash, feature_gates: answered } = body.experimentValues;
  if (!isRecord(answered)) return undefined;
  const gates = Object.fromEntries(
    Object.entries(answered).map(([spelling, gate]) => [
      spelling,
      isRecord(gate) ? gate.value : undefined,
    ]),
  );
  return parseGateValues({ nameHash, gates });
}

function booleansOf(values: Record<string, unknown>): Record<string, boolean> {
  const booleans: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === 'boolean') booleans[key] = value;
  }
  return booleans;
}

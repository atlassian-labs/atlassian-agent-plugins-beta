import { isRecord } from '../is-record.js';

const SCHEMA_VERSION = 1;

export function encodeEnvelope(value: unknown): string {
  return JSON.stringify({ schemaVersion: SCHEMA_VERSION, value });
}

/** Undefined where the text is not JSON or holds another schema version. */
export function decodeEnvelope(text: string): unknown {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(parsed) || parsed.schemaVersion !== SCHEMA_VERSION) return undefined;
  return parsed.value;
}

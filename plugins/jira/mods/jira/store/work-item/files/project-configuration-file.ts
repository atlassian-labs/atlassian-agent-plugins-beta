import type { ProjectConfiguration } from '../model/project-configuration.js';
import { isRecord } from '../is-record.js';
import { decodeEnvelope, encodeEnvelope } from './file-envelope.js';
import type { StoreFiles } from './store-files.js';

/** Undefined where the `configuration.json` at `path` is missing or unreadable. */
export async function readProjectConfiguration(
  files: StoreFiles,
  path: string,
): Promise<ProjectConfiguration | undefined> {
  const text = await files.read(path);
  const value = text === undefined ? undefined : decodeEnvelope(text);
  if (!isRecord(value)) return undefined;
  const { workTypes, fetchedAt } = value;
  if (!Array.isArray(workTypes) || typeof fetchedAt !== 'string') return undefined;
  // Checked to be a list only: the store wrote its entries.
  return { workTypes: workTypes as ProjectConfiguration['workTypes'], fetchedAt };
}

export function writeProjectConfiguration(
  files: StoreFiles,
  path: string,
  configuration: ProjectConfiguration,
): Promise<void> {
  return files.write(path, encodeEnvelope(configuration));
}

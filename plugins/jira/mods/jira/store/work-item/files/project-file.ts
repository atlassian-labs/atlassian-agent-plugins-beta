import type { Project } from '../model/project.js';
import { isRecord } from '../is-record.js';
import { decodeEnvelope, encodeEnvelope } from './file-envelope.js';
import { projectPath } from './paths.js';
import type { StoreFiles } from './store-files.js';

/** Writes `project.json` where it is missing or holds another name. */
export async function storeProject(
  files: StoreFiles,
  root: string,
  project: Project,
): Promise<void> {
  const path = projectPath(root, project.siteUrl, project.key);
  const text = await files.read(path);
  const stored = text === undefined ? undefined : decodeEnvelope(text);
  if (isRecord(stored) && stored.name === project.name) return;
  await files.write(path, encodeEnvelope(project));
}

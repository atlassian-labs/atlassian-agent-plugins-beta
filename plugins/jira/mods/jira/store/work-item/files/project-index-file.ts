import type { ProjectIndex, WorkItemIndexEntry } from '../model/project-index.js';
import { isRecord } from '../is-record.js';
import { decodeEnvelope, encodeEnvelope } from './file-envelope.js';
import type { StoreFiles } from './store-files.js';

/**
 * The shape of an index entry. Raise it whenever `WorkItemIndexEntry` changes.
 *
 * An entry is reused for as long as its work item file is unchanged, so an entry written in an
 * earlier shape would otherwise be read as the current one, with whatever the change added or
 * renamed missing: an assigned item listed as unassigned, for one. An index at another version is
 * read as empty instead, and every entry is rebuilt from its work item file.
 */
const INDEX_VERSION = 2;

/** Empty where the `index.json` at `path` is missing, unreadable or at another index version. Drops an entry it cannot read. */
export async function readProjectIndex(files: StoreFiles, path: string): Promise<ProjectIndex> {
  const text = await files.read(path);
  const value = text === undefined ? undefined : decodeEnvelope(text);
  if (!isRecord(value) || value.indexVersion !== INDEX_VERSION || !isRecord(value.entries)) {
    return { entries: {} };
  }
  const entries = Object.entries(value.entries).filter(([, entry]) => isIndexEntry(entry));
  // Each entry was just checked by isIndexEntry.
  return { entries: Object.fromEntries(entries) as ProjectIndex['entries'] };
}

export function writeProjectIndex(
  files: StoreFiles,
  path: string,
  index: ProjectIndex,
): Promise<void> {
  return files.write(path, encodeEnvelope({ indexVersion: INDEX_VERSION, entries: index.entries }));
}

// Checks only the discriminant and the file stamps: the store wrote the rest.
function isIndexEntry(value: unknown): value is WorkItemIndexEntry {
  if (!isRecord(value)) return false;
  if (value.detail !== 'summary' && value.detail !== 'full') return false;
  return typeof value.fileModifiedAt === 'number' && typeof value.fileSize === 'number';
}

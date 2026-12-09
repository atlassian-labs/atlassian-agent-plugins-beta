import type { StoredWorkItem } from '../model/work-item.js';
import type { WorkItemReference } from '../model/work-item-reference.js';
import { isRecord } from '../is-record.js';
import { decodeEnvelope, encodeEnvelope } from './file-envelope.js';
import { workItemPath } from './paths.js';
import type { StoreFiles } from './store-files.js';

export interface WorkItemFiles {
  read(reference: WorkItemReference): Promise<StoredWorkItem | undefined>;
  exists(reference: WorkItemReference): Promise<boolean>;
  write(record: StoredWorkItem): Promise<void>;
  remove(references: readonly WorkItemReference[]): Promise<void>;
  /** Runs `work` once every earlier turn on the same work item has settled. */
  inTurn<Result>(reference: WorkItemReference, work: () => Promise<Result>): Promise<Result>;
}

export function createWorkItemFiles(files: StoreFiles, root: string): WorkItemFiles {
  /** By path: the last turn asked for on each work item with one still unsettled. */
  const lastTurns = new Map<string, Promise<unknown>>();

  return {
    async read(reference) {
      const text = await files.read(workItemPath(root, reference));
      return text === undefined ? undefined : parseStoredWorkItem(text);
    },
    exists: (reference) => files.exists(workItemPath(root, reference)),
    write: (record) => files.write(workItemPath(root, record), encodeEnvelope(record)),
    remove: (references) =>
      files.remove(references.map((reference) => workItemPath(root, reference))),
    async inTurn(reference, work) {
      const path = workItemPath(root, reference);
      // An earlier turn's failure went to its own caller.
      const turn = (lastTurns.get(path) ?? Promise.resolve()).catch(() => undefined).then(work);
      lastTurns.set(path, turn);
      try {
        return await turn;
      } finally {
        if (lastTurns.get(path) === turn) lastTurns.delete(path);
      }
    },
  };
}

function parseStoredWorkItem(text: string): StoredWorkItem | undefined {
  const value = decodeEnvelope(text);
  if (!isRecord(value)) return undefined;
  if (value.detail !== 'summary' && value.detail !== 'full') return undefined;
  const identity = [value.siteUrl, value.key, value.id, value.updatedAt];
  if (!identity.every((field) => typeof field === 'string')) return undefined;
  // Checks only the discriminant, identity and version: the store wrote the rest.
  return value as unknown as StoredWorkItem;
}

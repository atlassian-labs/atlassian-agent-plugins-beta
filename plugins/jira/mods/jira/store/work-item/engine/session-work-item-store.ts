import type { EngineInterface } from 'claude-code';

import { type BuiltWorkItemStore, createWorkItemStore } from '../create-work-item-store.js';
import { createHostStoreFiles } from '../files/host-store-files.js';
import { sessionJiraReader } from './session-jira-reader';
import { sessionStoreRoot } from './session-store-root';

let store: Promise<BuiltWorkItemStore> | undefined;

export function sessionWorkItemStore($: EngineInterface): Promise<BuiltWorkItemStore> {
  store ??= buildWorkItemStore($);
  return store;
}

async function buildWorkItemStore($: EngineInterface): Promise<BuiltWorkItemStore> {
  return createWorkItemStore({
    reader: sessionJiraReader($),
    files: createHostStoreFiles($),
    clock: () => new Date(),
    root: await sessionStoreRoot($),
  });
}

import { atom, update } from 'claude-code';
import type { EngineInterface } from 'claude-code';

import { sessionJiraReader } from '../../store/index';
import type { SetupPort } from '../port';
import { parseRecord } from '../record';
import { sessionWorkingCopy } from './session-working-copy';
import { lookUpSpace } from './space-lookup';

const setupOffered = atom({ plugin: 'jira', key: 'setupOffered' } as const, false);

/** Setup's port onto the engine: the session's working copy's files and git, the connector, the stores. */
export function enginePort($: EngineInterface): SetupPort {
  return {
    repositoryRoot: async () => (await sessionWorkingCopy($))?.root ?? null,
    git: (args) => $.process.run(['git', ...args]),
    readText: async (path) => ((await $.fs.exists(path)) ? $.fs.read(path) : null),
    writeText: (path, text) => $.fs.write(path, text),
    lookUpSpace: (key) => lookUpSpace(sessionJiraReader($), key),
    readRecord: async (root) => parseRecord(await $.store.get(recordKey(root))),
    writeRecord: (root, record) => $.store.set(recordKey(root), record),
    claimOffer: async () => {
      let claimed = false;
      await update($, setupOffered, (offered) => {
        claimed = !offered;
        return true;
      });
      return claimed;
    },
  };
}

/** The store key a repository's setup record is kept under, across sessions. */
function recordKey(root: string): string {
  return `setup:${root}`;
}

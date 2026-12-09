import type { EngineInterface } from 'claude-code';

import { createConnectorJiraWriter } from '../jira/connector-jira-writer.js';
import type { JiraWriter, Write } from '../jira/jira-writer.js';
import type { ParentChange } from '../work-item-store.js';
import { feedWorkItemStore } from './feed-work-item-store';
import { sessionConnector } from './session-connector';

/** The connector's writer, storing the item each assign, transition and create leaves. A comment and a link answer with no item: their caller tells the store what they changed. */
export function sessionJiraWriter($: EngineInterface): JiraWriter {
  const writer = createConnectorJiraWriter(sessionConnector($));
  return {
    ...writer,
    assign: async (reference, accountId) =>
      stored($, await writer.assign(reference, accountId), () => ({ kind: 'unchanged' })),
    transition: async (reference, transitionId) =>
      stored($, await writer.transition(reference, transitionId), () => ({ kind: 'unchanged' })),
    // A new item has the parent its draft names or none: `unchanged` would have the store search Jira for one.
    create: async (draft) =>
      stored($, await writer.create(draft), (siteUrl) =>
        draft.parentKey === undefined
          ? { kind: 'cleared' }
          : { kind: 'set', parent: { siteUrl, key: draft.parentKey } },
      ),
  };
}

async function stored(
  $: EngineInterface,
  write: Write,
  parentChangeOn: (siteUrl: string) => ParentChange,
): Promise<Write> {
  if (write.kind !== 'written') return write;
  const { item, project } = write;
  const parentChange = parentChangeOn(item.siteUrl);
  await feedWorkItemStore($, { kind: 'written', item, project, parentChange });
  return write;
}

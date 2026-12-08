import type { EngineInterface } from 'claude-code';

import type { OpenResult } from '../store/index';
import { firstLine } from '../message';
import { openPaneFrom, showItem } from '../pane/index';
import { answerTool, defineTool } from './define-tool';
import { connectorUnread, type Done, type Outcome } from './outcome';
import { callWith } from './named-call';
import { keyCorrected, notInJira, resolveWorkItem } from './resolve-work-item';

export const SHOW_ITEM = defineTool({
  name: 'show_item',
  description:
    'Shows the user one Jira work item in the Jira pane, read fresh from Jira. Call it when the user asks to see, open or show a work item. It answers what it showed and none of the item, so read the item with the Atlassian connector where you need its content.',
  inputs: { key: 'The work item key, such as PROJ-123.' },
});

export function answerShowItem(
  $: EngineInterface,
  given: Readonly<Record<string, unknown>>,
): Promise<{ result: string } | { deny: string }> {
  return answerTool($, SHOW_ITEM, {
    given,
    run: (input) => {
      const call = callWith(SHOW_ITEM.spec.name, input);
      return showItemByKey($, input.key, {
        source: 'tool',
        retry: call,
        onWrongKey: keyCorrected(call),
      });
    },
  });
}

/** What `/jira-show` does with its argument. */
export function showItemByCommand($: EngineInterface, key: string): Promise<Outcome> {
  return showItemByKey($, key, {
    source: 'command-with-key',
    retry: 'show it again',
    onWrongKey: 'Check the key, then show it again.',
  });
}

interface Shown {
  /** What opened the pane on the item. */
  source: 'command-with-key' | 'tool';
  /** What to do once a failed read is put right. */
  retry: string;
  /** What to do about a key Jira has no item for. */
  onWrongKey: string;
}

/** Opens the pane on the item a key names. */
async function showItemByKey($: EngineInterface, key: string, shown: Shown): Promise<Outcome> {
  const resolved = await resolveWorkItem($, key, {
    onChosen: { kind: 'nothing' },
    retry: shown.retry,
  });
  if (resolved.kind !== 'resolved') return resolved;
  await openPaneFrom($, shown.source, { paneTab: 'item' });
  return outcomeOf(resolved.reference.key, await showItem($, resolved.reference), shown);
}

function outcomeOf(asked: string, answer: OpenResult, { retry, onWrongKey }: Shown): Outcome {
  if (answer.kind === 'found') {
    const { key } = answer.item;
    const moved = key === asked ? '' : `, which ${asked} was moved to`;
    return shown(key, `Showing ${key}${moved} in the Jira pane.`);
  }
  if (answer.kind === 'gone') {
    return notInJira(asked, onWrongKey);
  }
  const reason = firstLine(answer.message);
  if (answer.stored === undefined) {
    return connectorUnread({
      what: `${asked} could not be read from Jira and no copy of it is stored`,
      consequence: 'there is nothing to show',
      reason: answer.message,
      retry,
    });
  }
  const copy =
    answer.stored.detail === 'full'
      ? `the copy of ${asked} last read in full at ${answer.stored.detailSyncedAt}`
      : `the stored summary of ${asked}, which has not been read in full`;
  return {
    ...shown(asked, `Showing ${copy} in the Jira pane.`),
    caveats: [
      {
        code: 'jira-unreadable',
        message: `Jira could not be read, so the Jira pane shows a stored copy. The read failed with: ${reason}`,
      },
    ],
  };
}

function shown(key: string, summary: string): Done {
  return { kind: 'done', summary, facts: { key }, items: [], steps: [], caveats: [] };
}

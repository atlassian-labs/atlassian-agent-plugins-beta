import type { EngineInterface } from 'claude-code';

import { messageOf } from '../../../message';
import type { AgentCallEffect } from '../jira/parse-agent-call.js';
import type { WorkItemReference } from '../model/work-item-reference.js';
import type { SyncResult, WorkItemStore } from '../work-item-store.js';
import { reportStoreFailure } from './report-store-failure';
import { sessionWorkItemStore } from './session-work-item-store';
import { publishStoreFeed } from './store-feed';

type StoreChange = Exclude<AgentCallEffect, { kind: 'none' } | { kind: 'unreadable' }>;

/** Stores what a read or a write of Jira left, then publishes what that changed. Never throws: a read or a write of Jira stands whatever the store does. */
export async function feedWorkItemStore(
  $: EngineInterface,
  effect: AgentCallEffect,
): Promise<void> {
  if (effect.kind === 'none' || effect.kind === 'unreadable') return;
  try {
    const result = await applyChange(await sessionWorkItemStore($), effect);
    if (result.kind !== 'synced') {
      reportStoreFailure($, result.message);
      return;
    }
    await publishStoreFeed({
      touched: touchedBy(effect),
      changed: [...result.changed, ...result.removed],
    });
  } catch (error) {
    reportStoreFailure($, messageOf(error));
  }
}

function applyChange(
  store: Pick<WorkItemStore, 'syncSummaries' | 'syncSummariesByKey' | 'recordWrite'>,
  change: StoreChange,
): Promise<SyncResult> {
  if (change.kind === 'read') {
    return store.syncSummaries(change.reference.siteUrl, [change.reference.key]);
  }
  if (change.kind === 'reread') return store.syncSummaries(change.siteUrl, change.keys);
  if (change.kind === 'reread-by-key') return store.syncSummariesByKey(change.keys);
  return store.recordWrite(change.item, change.project, change.parentChange);
}

function touchedBy(effect: StoreChange): WorkItemReference[] {
  if (effect.kind === 'read') return [effect.reference];
  if (effect.kind === 'written') return [effect.item];
  return [];
}

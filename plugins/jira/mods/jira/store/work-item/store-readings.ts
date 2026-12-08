import type { WorkItemFiles } from './files/work-item-files.js';
import type { StoredWorkItem, WorkItemSummary } from './model/work-item.js';
import type { WorkItemReference } from './model/work-item-reference.js';
import { isEarlier } from './updated-at.js';

/** Stores one reading per key by the writing rules, and answers the references whose files changed. */
export async function storeReadings(
  workItems: WorkItemFiles,
  readings: readonly StoredWorkItem[],
): Promise<WorkItemReference[]> {
  const changed: WorkItemReference[] = [];
  for (const reading of oneReadingPerKey(readings)) {
    const record = await workItems.inTurn(reading, () => storeReading(workItems, reading));
    if (record === undefined) continue;
    changed.push({ siteUrl: record.siteUrl, key: record.key });
  }
  return changed;
}

/** The record written, or undefined where the reading changes nothing. */
async function storeReading(
  workItems: WorkItemFiles,
  reading: StoredWorkItem,
): Promise<StoredWorkItem | undefined> {
  const record = settle(await workItems.read(reading), reading);
  if (record !== undefined) await workItems.write(record);
  return record;
}

function oneReadingPerKey(readings: readonly StoredWorkItem[]): StoredWorkItem[] {
  const byKey = new Map<string, StoredWorkItem>();
  for (const reading of readings) {
    const held = byKey.get(reading.key);
    if (held?.detail === 'full' && reading.detail === 'summary') continue;
    byKey.set(reading.key, reading);
  }
  return [...byKey.values()];
}

/** The record to write, or undefined where the reading changes nothing. */
function settle(
  stored: StoredWorkItem | undefined,
  reading: StoredWorkItem,
): StoredWorkItem | undefined {
  if (stored === undefined) return reading;
  if (reading.detail === 'full') {
    return isEarlier(reading.updatedAt, stored.updatedAt) ? undefined : reading;
  }
  if (isEarlier(reading.updatedAt, stored.updatedAt)) return undefined;
  const record = withSummary(stored, reading);
  // Jira gives the update time to the minute, so a reading of the same time can still differ.
  return JSON.stringify(record) === JSON.stringify(stored) ? undefined : record;
}

function withSummary(stored: StoredWorkItem, summary: WorkItemSummary): StoredWorkItem {
  return {
    ...stored,
    siteUrl: summary.siteUrl,
    key: summary.key,
    id: summary.id,
    summary: summary.summary,
    type: summary.type,
    status: summary.status,
    priority: summary.priority,
    parent: summary.parent,
    assignee: summary.assignee,
    links: summary.links ?? stored.links,
    updatedAt: summary.updatedAt,
  };
}

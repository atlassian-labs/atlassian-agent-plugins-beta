import { captureProjectConfiguration } from './capture-project-configuration.js';
import { storeProject } from './files/project-file.js';
import type { WorkItem } from './model/work-item.js';
import type { WorkItemReference } from './model/work-item-reference.js';
import type { StoreContext } from './store-context.js';
import { storeNamedItems } from './store-named-items.js';
import { storeReadings } from './store-readings.js';
import type { OpenResult } from './work-item-store.js';

export async function open(
  context: StoreContext,
  reference: WorkItemReference,
): Promise<OpenResult> {
  const read = await context.reader.readFull(reference);
  if (read.kind === 'failed') {
    const stored = await context.workItems.read(reference);
    return { kind: 'unavailable', message: read.message, stored };
  }
  if (read.kind === 'gone') {
    await context.workItems.remove([reference]);
    return { kind: 'gone' };
  }
  const item: WorkItem = {
    ...read.item,
    detailVersion: read.item.updatedAt,
    detailSyncedAt: context.clock().toISOString(),
  };
  await storeReadings(context.workItems, [item]);
  await storeProject(context.files, context.root, read.project);
  if (item.key !== reference.key) await context.workItems.remove([reference]);
  const namedKeys = read.namedItems.map((named) => named.key);
  const namedItems = await storeNamedItems(context, item.siteUrl, namedKeys);
  const { siteUrl, key: projectKey } = read.project;
  const configuration = await captureProjectConfiguration(context, siteUrl, projectKey);
  return { kind: 'found', item, recentComments: read.recentComments, namedItems, configuration };
}

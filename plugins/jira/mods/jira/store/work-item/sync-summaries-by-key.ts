import { sitesOfProject } from './sites-of-project.js';
import type { StoreContext } from './store-context.js';
import { syncSummaries } from './sync-summaries.js';
import { splitKey } from './work-item-key.js';
import type { SyncResult } from './work-item-store.js';

/** One search per site. A key whose project is stored on no site, or on several, is left alone. */
export async function syncSummariesByKey(
  context: StoreContext,
  keys: readonly string[],
): Promise<SyncResult> {
  const keysBySite = new Map<string, string[]>();
  for (const key of keys) {
    const sites = await sitesOfProject(context, splitKey(key).projectKey);
    const [siteUrl] = sites;
    if (sites.length !== 1 || siteUrl === undefined) continue;
    keysBySite.set(siteUrl, [...(keysBySite.get(siteUrl) ?? []), key]);
  }
  const results = await Promise.all(
    [...keysBySite].map(([siteUrl, siteKeys]) => syncSummaries(context, siteUrl, siteKeys)),
  );
  return mergeResults(results);
}

function mergeResults(results: readonly SyncResult[]): SyncResult {
  const messages = results.flatMap((result) =>
    result.kind === 'unavailable' ? [result.message] : [],
  );
  if (messages.length > 0) return { kind: 'unavailable', message: messages.join(' ') };
  const synced = results.flatMap((result) => (result.kind === 'synced' ? [result] : []));
  return {
    kind: 'synced',
    changed: synced.flatMap((result) => result.changed),
    removed: synced.flatMap((result) => result.removed),
  };
}

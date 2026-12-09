import { resolveReference } from './resolve-reference.js';
import type { WorkItemStore } from './work-item-store.js';

type SiteStore = Pick<
  WorkItemStore,
  'sitesOfProject' | 'resolveSite' | 'offeredSites' | 'syncSummaries'
>;

export type KeySite =
  | { kind: 'found'; siteUrl: string }
  /** No site holds the key, or several do. */
  | { kind: 'none' }
  /** No stored site holds the key, and the account's other sites could not be listed. */
  | { kind: 'sites-unread'; message: string };

/** The one site that holds the key. A key whose project is not stored is read from every site the account reaches, which stores it where it is found; a site answers the same for a key it lacks as for a read that failed, so neither is told apart. */
export async function siteUrlOfKey(store: SiteStore, key: string): Promise<KeySite> {
  const stored = await resolveReference(store, key);
  if (stored.kind === 'resolved') return { kind: 'found', siteUrl: stored.reference.siteUrl };
  if (stored.kind !== 'unknown-project') return { kind: 'none' };
  const offered = await store.offeredSites();
  await Promise.all(offered.siteUrls.map((siteUrl) => store.syncSummaries(siteUrl, [key])));
  const read = await resolveReference(store, key);
  if (read.kind === 'resolved') return { kind: 'found', siteUrl: read.reference.siteUrl };
  if (offered.kind === 'stored-only') return { kind: 'sites-unread', message: offered.message };
  return { kind: 'none' };
}

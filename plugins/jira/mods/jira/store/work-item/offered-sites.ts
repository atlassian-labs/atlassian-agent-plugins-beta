import { storedSiteUrls } from './files/stored-sites.js';
import type { StoreContext } from './store-context.js';
import type { OfferedSites } from './work-item-store.js';

/** The account's sites keep the order Jira lists them in. */
export async function offeredSites(context: StoreContext): Promise<OfferedSites> {
  const { files, reader, root } = context;
  const stored = await storedSiteUrls(files, root);
  const read = await reader.readAccessibleSites();
  if (read.kind === 'failed') {
    return { kind: 'stored-only', siteUrls: stored, message: read.message };
  }
  const unstored = read.siteUrls.filter((siteUrl) => !stored.includes(siteUrl));
  return { kind: 'all', siteUrls: [...stored, ...unstored] };
}

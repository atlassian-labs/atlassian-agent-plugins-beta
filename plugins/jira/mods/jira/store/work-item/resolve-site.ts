import { siteAliasesPath } from './files/paths.js';
import { readSiteAliases, writeSiteAliases } from './files/site-aliases-file.js';
import { storedSiteUrls } from './files/stored-sites.js';
import { parseSiteSpelling } from './site-spelling.js';
import type { StoreContext } from './store-context.js';
import type { SiteResolution } from './work-item-store.js';

/** Calls Jira only for a spelling that is neither a stored site's host nor one of its aliases. */
export async function resolveSite(
  context: StoreContext,
  spelling: string,
): Promise<SiteResolution> {
  const { files, reader, root } = context;
  const parsed = parseSiteSpelling(spelling);
  if (parsed === undefined) {
    throw new Error(
      `"${spelling}" is not a Jira site. Pass a URL such as https://example.atlassian.net, a hostname such as example.atlassian.net, a tenant name such as example, or the site's cloud ID.`,
    );
  }
  const { alias, cloudId } = parsed;

  const siteUrls = await storedSiteUrls(files, root);
  const ownSiteUrl = siteUrls.find((siteUrl) => new URL(siteUrl).host === alias);
  if (ownSiteUrl !== undefined) return { kind: 'resolved', siteUrl: ownSiteUrl };
  for (const siteUrl of siteUrls) {
    const aliases = await readSiteAliases(files, siteAliasesPath(root, siteUrl));
    if (aliases.includes(alias)) return { kind: 'resolved', siteUrl };
  }

  const read = await reader.readSiteUrl(cloudId);
  if (read.kind === 'failed') return { kind: 'unavailable', message: read.message };
  const { siteUrl } = read;
  const path = siteAliasesPath(root, siteUrl);
  const stored = await readSiteAliases(files, path);
  // Written even with no alias to add, so the site has a directory and its own host resolves with no call.
  const isOwnHost = alias === new URL(siteUrl).host;
  await writeSiteAliases(files, path, isOwnHost ? stored : [...stored, alias]);
  return { kind: 'resolved', siteUrl };
}

import type { WorkItemReference } from './model/work-item-reference.js';
import type { WorkItemStore } from './work-item-store.js';
import { PROJECT_KEY_PATTERN } from './work-item-key.js';

export type ReferenceResolution =
  | { kind: 'resolved'; reference: WorkItemReference }
  /** The project is stored on each of these, and the caller chooses among them. */
  | { kind: 'several-sites'; key: string; siteUrls: readonly string[] }
  | { kind: 'unknown-project'; key: string }
  /** The site a URL is on could not be resolved. */
  | { kind: 'unavailable'; message: string };

const WORK_ITEM_KEY = new RegExp(`^(${PROJECT_KEY_PATTERN})-\\d+$`);

/** A URL resolves to the site its origin spells, whatever is stored. A key resolves only where its project is stored on one site. */
export async function resolveReference(
  store: Pick<WorkItemStore, 'sitesOfProject' | 'resolveSite'>,
  keyOrUrl: string,
): Promise<ReferenceResolution> {
  const fromUrl = parseWorkItemUrl(keyOrUrl);
  if (fromUrl) {
    const site = await store.resolveSite(fromUrl.origin);
    if (site.kind === 'unavailable') return site;
    return { kind: 'resolved', reference: { siteUrl: site.siteUrl, key: fromUrl.key } };
  }
  const parsed = parseKey(keyOrUrl);
  if (parsed === undefined) {
    throw new Error(
      `"${keyOrUrl}" is neither a work item key nor a work item URL. Pass a key such as PROJ-123 or a URL such as https://example.atlassian.net/browse/PROJ-123.`,
    );
  }
  const { key, projectKey } = parsed;
  const siteUrls = await store.sitesOfProject(projectKey);
  const [siteUrl, ...otherSiteUrls] = siteUrls;
  if (siteUrl === undefined) return { kind: 'unknown-project', key };
  if (otherSiteUrls.length > 0) return { kind: 'several-sites', key, siteUrls };
  return { kind: 'resolved', reference: { siteUrl, key } };
}

/** Undefined where the text is not an https URL with a work item key in its path. The origin is a spelling of the site, not the site. */
function parseWorkItemUrl(text: string): { origin: string; key: string } | undefined {
  if (!URL.canParse(text)) return undefined;
  const { protocol, origin, pathname } = new URL(text);
  const keys = pathname.split('/').flatMap((segment) => parseKey(segment)?.key ?? []);
  const key = keys.at(-1);
  if (protocol !== 'https:' || key === undefined) return undefined;
  return { origin, key };
}

/** Undefined where the text is not shaped like a work item key. Jira reads a key in any case. */
function parseKey(text: string): { key: string; projectKey: string } | undefined {
  const key = text.toUpperCase();
  const projectKey = WORK_ITEM_KEY.exec(key)?.[1];
  return projectKey === undefined ? undefined : { key, projectKey };
}

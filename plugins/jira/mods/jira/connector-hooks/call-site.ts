import type { EngineInterface } from 'claude-code';

import {
  namedKeysOf,
  parseSiteSpelling,
  reportStoreFailure,
  sessionWorkItemStore,
  siteUrlOfKey,
  type WorkItemStore,
} from '../store/index';
import { messageOf } from '../message';

/** The one site that holds every work item and project a call names, where the call names another; undefined where the call names no site to replace or no key, where its keys are not all on one site, and where its site is that one in another spelling. Never throws: the agent's call then runs as it was made. */
export async function siteUrlOfCall(
  $: EngineInterface,
  args: Readonly<Record<string, unknown>>,
): Promise<string | undefined> {
  if (typeof args.cloudId !== 'string') return undefined;
  const { itemKeys, projectKeys } = namedKeysOf(args);
  if (itemKeys.length === 0 && projectKeys.length === 0) return undefined;
  try {
    const store = await sessionWorkItemStore($);
    const siteUrls = await Promise.all([
      ...itemKeys.map((key) => siteUrlOfItem($, store, key)),
      ...projectKeys.map((projectKey) => siteUrlOfProject(store, projectKey)),
    ]);
    const [siteUrl, ...others] = new Set(siteUrls);
    if (others.length > 0) return undefined;
    // A rewrite to the site the call already names changes its input, which auto mode then refuses to approve.
    return parseSiteSpelling(args.cloudId)?.cloudId === siteUrl ? undefined : siteUrl;
  } catch (error) {
    reportStoreFailure($, messageOf(error));
    return undefined;
  }
}

async function siteUrlOfItem(
  $: EngineInterface,
  store: Parameters<typeof siteUrlOfKey>[0],
  key: string,
): Promise<string | undefined> {
  const site = await siteUrlOfKey(store, key);
  if (site.kind === 'sites-unread') reportStoreFailure($, site.message);
  return site.kind === 'found' ? site.siteUrl : undefined;
}

/** The one site the project is stored on. */
async function siteUrlOfProject(
  store: Pick<WorkItemStore, 'sitesOfProject'>,
  projectKey: string,
): Promise<string | undefined> {
  const [siteUrl, ...others] = await store.sitesOfProject(projectKey);
  return others.length === 0 ? siteUrl : undefined;
}

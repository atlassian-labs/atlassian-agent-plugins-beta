import { blockingLinkType } from './blocking-link-type.js';
import { captureProjectConfiguration } from './capture-project-configuration.js';
import { chooseBlockingLinkType } from './choose-blocking-link-type.js';
import { currentUser } from './current-user.js';
import { createWorkItemFiles } from './files/work-item-files.js';
import { find } from './find.js';
import { listChildren } from './list-children.js';
import { listProject } from './list-project.js';
import { offeredSites } from './offered-sites.js';
import { open } from './open.js';
import { recordWrite } from './record-write.js';
import { refreshChildren } from './refresh-children.js';
import { removeExpired } from './remove-expired.js';
import { rereadBlockingLinkType } from './reread-blocking-link-type.js';
import { rereadProjectConfiguration } from './reread-project-configuration.js';
import { resolveSite } from './resolve-site.js';
import { sitesOfProject } from './sites-of-project.js';
import type { StoreContext } from './store-context.js';
import { syncSummaries } from './sync-summaries.js';
import { syncSummariesByKey } from './sync-summaries-by-key.js';
import type { WorkItemStore } from './work-item-store.js';

/** The store less the operations nothing calls yet. */
export type BuiltWorkItemStore = Omit<WorkItemStore, 'remove' | 'projectConfiguration'>;

export function createWorkItemStore(parts: Omit<StoreContext, 'workItems'>): BuiltWorkItemStore {
  const context: StoreContext = {
    ...parts,
    workItems: createWorkItemFiles(parts.files, parts.root),
  };
  return {
    find: (reference) => find(context, reference),
    open: (reference) => open(context, reference),
    syncSummaries: (siteUrl, keys) => syncSummaries(context, siteUrl, keys),
    syncSummariesByKey: (keys) => syncSummariesByKey(context, keys),
    recordWrite: (written, project, parentChange) =>
      recordWrite(context, { written, project, parentChange }),
    refreshChildren: (parent, onPageStored) => refreshChildren(context, parent, onPageStored),
    listChildren: (parent) => listChildren(context, parent),
    listProject: (siteUrl, projectKey) => listProject(context, siteUrl, projectKey),
    sitesOfProject: (projectKey) => sitesOfProject(context, projectKey),
    offeredSites: () => offeredSites(context),
    resolveSite: (spelling) => resolveSite(context, spelling),
    removeExpired: () => removeExpired(context),
    currentUser: () => currentUser(context),
    captureProjectConfiguration: (siteUrl, projectKey) =>
      captureProjectConfiguration(context, siteUrl, projectKey),
    rereadProjectConfiguration: (siteUrl, projectKey) =>
      rereadProjectConfiguration(context, siteUrl, projectKey),
    blockingLinkType: (siteUrl) => blockingLinkType(context, siteUrl),
    rereadBlockingLinkType: (siteUrl) => rereadBlockingLinkType(context, siteUrl),
    chooseBlockingLinkType: (siteUrl, linkTypeName) =>
      chooseBlockingLinkType(context, siteUrl, linkTypeName),
  };
}

import type { Comment } from './model/comment.js';
import type { CurrentUser } from './model/current-user.js';
import type { LinkType } from './model/link-type.js';
import type { Project } from './model/project.js';
import type { ProjectConfiguration } from './model/project-configuration.js';
import type { ProjectIndex } from './model/project-index.js';
import type { StoredWorkItem, WorkItem, WorkItemSummary } from './model/work-item.js';
import type { WorkItemReference } from './model/work-item-reference.js';

/** The only way the rest of the plugin reaches work items. */
export interface WorkItemStore {
  /** Never calls Jira. */
  find(reference: WorkItemReference): Promise<StoredWorkItem | undefined>;

  /** Always reads the item in full from Jira and stores it. */
  open(reference: WorkItemReference): Promise<OpenResult>;

  /** Reads these keys from Jira as summaries and stores them. */
  syncSummaries(siteUrl: string, keys: readonly string[]): Promise<SyncResult>;

  /** As `syncSummaries`, on the one site each key's project is stored on. */
  syncSummariesByKey(keys: readonly string[]): Promise<SyncResult>;

  /** Reads Jira only where the item's parent cannot be known. */
  recordWrite(
    written: WrittenWorkItem,
    project: Project,
    parentChange: ParentChange,
  ): Promise<SyncResult>;

  /** Reads an item and its children from Jira as summaries, calling `onPageStored` after each page that changed a stored item, then deletes the stored children Jira no longer returns. */
  refreshChildren(
    parent: WorkItemReference,
    onPageStored: () => Promise<void>,
  ): Promise<SyncResult>;

  /** The stored children of an item, by key, in any project on its site. Never calls Jira. */
  listChildren(parent: WorkItemReference): Promise<ProjectIndex['entries']>;

  /** Brought up to date with the project's files. */
  listProject(siteUrl: string, projectKey: string): Promise<ProjectIndex>;

  sitesOfProject(projectKey: string): Promise<readonly string[]>;

  /** The sites a work item may be on: the stored ones first, then the rest the signed-in account reaches. */
  offeredSites(): Promise<OfferedSites>;

  /** The site a URL, a hostname, a tenant name or the connector's UUID names. Calls Jira only for a spelling not seen before. */
  resolveSite(spelling: string): Promise<SiteResolution>;

  remove(reference: WorkItemReference): Promise<void>;

  /** Answers how many items it deleted. */
  removeExpired(): Promise<number>;

  /** Read from Jira the first time. */
  currentUser(): Promise<CurrentUser>;

  /** Never calls Jira. */
  projectConfiguration(
    siteUrl: string,
    projectKey: string,
  ): Promise<ProjectConfiguration | undefined>;

  /** Reads Jira only where no configuration of the project is stored. */
  captureProjectConfiguration(siteUrl: string, projectKey: string): Promise<ConfigurationCapture>;

  /** Reads Jira, replacing any stored configuration of the project. */
  rereadProjectConfiguration(siteUrl: string, projectKey: string): Promise<ConfigurationCapture>;

  /** Reads Jira only where none of the site's link types are stored. */
  blockingLinkType(siteUrl: string): Promise<BlockingLinkType>;

  /** Reads Jira, replacing the site's stored link types. */
  rereadBlockingLinkType(siteUrl: string): Promise<BlockingLinkType>;

  /** Never calls Jira. */
  chooseBlockingLinkType(siteUrl: string, linkTypeName: string): Promise<void>;
}

export type BlockingLinkType =
  | { kind: 'found'; linkType: LinkType }
  /** No type is named Blocks or was chosen, and several read "is blocked by": only the user may pick one. */
  | { kind: 'ambiguous'; candidates: readonly LinkType[] }
  /** No type reads "is blocked by". */
  | { kind: 'missing' }
  /** The read failed and nothing was written. */
  | { kind: 'unavailable'; message: string };

export type OpenResult =
  /** `item.key` differs from the key asked for where the item was moved. `namedItems` reports storing the items it names. */
  | {
      kind: 'found';
      item: WorkItem;
      recentComments: readonly Comment[];
      namedItems: SyncResult;
      configuration: ConfigurationCapture;
    }
  /** Jira answered 404 or 403. The stored item, if any, has been deleted. */
  | { kind: 'gone' }
  /** `stored` is what the store still holds. */
  | { kind: 'unavailable'; message: string; stored?: StoredWorkItem };

/** What a create, an edit or a transition answers. */
export type WrittenWorkItem = Omit<WorkItemSummary, 'detail' | 'parent' | 'links'>;

export type ParentChange =
  /** The write did not touch the parent: keep the stored one. */
  { kind: 'unchanged' } | { kind: 'set'; parent: WorkItemReference } | { kind: 'cleared' };

export type ConfigurationCapture =
  /** The project has a stored configuration, read now or earlier. */
  | { kind: 'stored'; configuration: ProjectConfiguration }
  /** The read failed and nothing was written: a configuration stored before is kept. */
  | { kind: 'unavailable'; message: string };

export type SyncResult =
  | { kind: 'synced'; changed: readonly WorkItemReference[]; removed: readonly WorkItemReference[] }
  | { kind: 'unavailable'; message: string };

export type OfferedSites =
  | { kind: 'all'; siteUrls: readonly string[] }
  /** The account's sites could not be read. */
  | { kind: 'stored-only'; siteUrls: readonly string[]; message: string };

export type SiteResolution =
  /** `siteUrl` is the URL the site is stored under, whatever spelling was given. */
  | { kind: 'resolved'; siteUrl: string }
  /** The connector could not resolve the spelling, or the search did not complete. */
  | { kind: 'unavailable'; message: string };

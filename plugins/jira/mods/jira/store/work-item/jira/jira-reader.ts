import type { Comment } from '../model/comment.js';
import type { LinkType } from '../model/link-type.js';
import type { Project } from '../model/project.js';
import type { ProjectWorkType } from '../model/project-configuration.js';
import type { SignedInPerson } from '../model/signed-in-person.js';
import type { WorkItem, WorkItemSummary } from '../model/work-item.js';
import type { WorkItemReference } from '../model/work-item-reference.js';

/** The only place that knows the connector's tool names, envelopes and field ids. */
export interface JiraReader {
  readFull(reference: WorkItemReference): Promise<FullRead>;
  /** Every page of the search, each handed to `onPage` as it arrives. */
  searchSummaries(
    siteUrl: string,
    jql: string,
    onPage?: (page: SummaryPage) => Promise<void>,
  ): Promise<SummarySearch>;
  /** The site that answers to `cloudId`, a URL or the connector's UUID, from a search that matches nothing or, where its answer names no site, from the URL or the accessible site with that id. */
  readSiteUrl(cloudId: string): Promise<SiteRead>;
  /** The sites the signed-in account reaches Jira on. */
  readAccessibleSites(): Promise<AccessibleSitesRead>;
  currentAccountId(): Promise<string>;
  /** The signed-in account's name and email, read from the first Jira site it reaches. */
  readSignedInPerson(): Promise<SignedInPersonRead>;
  readProjectConfiguration(siteUrl: string, projectKey: string): Promise<ProjectConfigurationRead>;
  readLinkTypes(siteUrl: string): Promise<LinkTypesRead>;
}

export type LinkTypesRead =
  { kind: 'link-types'; linkTypes: readonly LinkType[] } | { kind: 'failed'; message: string };

export type FullRead =
  /** `namedItems` are the parent, sub-tasks and linked items the response embeds. `recentComments` are its 20 most recent. */
  | {
      kind: 'item';
      item: ReadWorkItem;
      project: Project;
      namedItems: readonly WorkItemReference[];
      recentComments: readonly Comment[];
    }
  | { kind: 'gone' }
  | { kind: 'failed'; message: string };

/** `open` sets the detail's version and sync time. */
export type ReadWorkItem = Omit<WorkItem, 'detailVersion' | 'detailSyncedAt'>;

export interface SummaryPage {
  items: readonly WorkItemSummary[];
  projects: readonly Project[];
}

export type SummarySearch = ({ kind: 'rows' } & SummaryPage) | { kind: 'failed'; message: string };

export type SiteRead = { kind: 'site'; siteUrl: string } | { kind: 'failed'; message: string };

export type AccessibleSitesRead =
  | {
      kind: 'sites';
      siteUrls: readonly string[];
      /** The cloud id of each site that names one, by the site's URL. */
      cloudIds: Readonly<Record<string, string>>;
    }
  | { kind: 'failed'; message: string };

export type SignedInPersonRead =
  { kind: 'person'; person: SignedInPerson } | { kind: 'failed'; message: string };

export type ProjectConfigurationRead =
  | { kind: 'configuration'; workTypes: readonly ProjectWorkType[] }
  /** Jira answered that the project is not there, or not visible to the signed-in account. */
  | { kind: 'missing'; message: string }
  | { kind: 'failed'; message: string };

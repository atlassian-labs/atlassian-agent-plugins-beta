import type { LinkType } from '../model/link-type.js';
import type { Project } from '../model/project.js';
import type { WorkItemSummary } from '../model/work-item.js';
import type { Connector } from './connector.js';
import type {
  AccessibleSitesRead,
  FullRead,
  JiraReader,
  LinkTypesRead,
  SignedInPersonRead,
  SiteRead,
  SummaryPage,
  SummarySearch,
} from './jira-reader.js';
import { parseFullRead } from './parse-full-read.js';
import {
  failedFrom,
  readList,
  readNamed,
  readOptional,
  readOrigin,
  readRecord,
  readString,
  readUser,
} from './parse-fields.js';
import { parseIssueNodes, parseSearchSiteUrl } from './parse-issue-nodes.js';
import { parseSummary } from './parse-work-item-header.js';
import { readAccountId } from './read-account-id.js';
import { readIssue, searchIssues } from './read-issues.js';
import { readProjectConfiguration } from './read-project-configuration.js';

const FULL_FIELDS = [
  'summary',
  'description',
  'issuetype',
  'status',
  'statuscategorychangedate',
  'priority',
  'resolution',
  'resolutiondate',
  'assignee',
  'reporter',
  'creator',
  'parent',
  'subtasks',
  'issuelinks',
  'project',
  'labels',
  'components',
  'fixVersions',
  'versions',
  'duedate',
  'created',
  'updated',
  'attachment',
  'comment',
];

const SUMMARY_FIELDS = [
  'summary',
  'issuetype',
  'status',
  'priority',
  'parent',
  'assignee',
  'issuelinks',
  'project',
  'updated',
];

/** Keeps a page, at about 3,000 characters a summary and 900 a link, under the size the host returns an answer whole at. */
const FIRST_PAGE_SIZE = 10;

/** Matches nothing and names no key or project: a search for a key that does not exist answers an error and no `webUrl`. */
const NO_ROWS_JQL = 'created > "2999-01-01"';

/** Jira answers 404 for an item that does not exist or is hidden, and 403 for one the user may not read. */
const GONE_STATUS_CODES = new Set([403, 404]);

const NO_JIRA_SITE =
  'The signed-in Atlassian account reaches no Jira site to read its name and email from. Sign in to the Atlassian server with a Jira account in /mcp, then retry.';

const NO_EMAIL =
  "Jira did not give the signed-in account's email address. Make the email visible in the Atlassian account's profile settings, then retry.";

export function createConnectorJiraReader(connector: Connector): JiraReader {
  async function readAccessibleSites(): Promise<AccessibleSitesRead> {
    const answer = await connector.call('getAccessibleAtlassianResources', {});
    if (answer.kind !== 'answer') return { kind: 'failed', message: answer.message };
    try {
      return { kind: 'sites', ...parseJiraSites(answer.value) };
    } catch (error) {
      return failedFrom(error);
    }
  }

  /** The site a URL or a cloud id names, where a search's answer does not say: the URL's own, else the accessible site with that id. */
  async function siteUrlOf(cloudId: string): Promise<string | undefined> {
    if (URL.canParse(cloudId)) return new URL(cloudId).origin;
    const answer = await connector.call('getAccessibleAtlassianResources', {});
    if (answer.kind !== 'answer') return undefined;
    return parseSites(answer.value).find((site) => site.cloudId === cloudId)?.siteUrl;
  }

  return {
    async readFull(reference): Promise<FullRead> {
      const answer = await readIssue(connector, reference, FULL_FIELDS);
      if (answer.kind !== 'answer') {
        const isGone =
          answer.kind === 'error' &&
          answer.statusCode !== undefined &&
          GONE_STATUS_CODES.has(answer.statusCode);
        return isGone ? { kind: 'gone' } : { kind: 'failed', message: answer.message };
      }
      try {
        const [node] = parseIssueNodes(answer.value, reference.siteUrl).nodes;
        if (node !== undefined) return parseFullRead(node, 'issues.nodes[0]');
        return { kind: 'failed', message: `Jira answered no work item for ${reference.key}.` };
      } catch (error) {
        return failedFrom(error);
      }
    },

    async searchSummaries(siteUrl, jql, onPage): Promise<SummarySearch> {
      const items: WorkItemSummary[] = [];
      const projects = new Map<string, Project>();
      let nextPageToken: string | undefined;
      let pageSize = FIRST_PAGE_SIZE;
      for (;;) {
        const answer = await searchIssues(connector, siteUrl, {
          jql,
          fields: SUMMARY_FIELDS,
          maxResults: pageSize,
          ...(nextPageToken === undefined ? {} : { nextPageToken }),
        });
        // The host answers text that is not JSON in place of an answer too large to return whole.
        if (answer.kind === 'not-json' && pageSize > 1) {
          pageSize = Math.ceil(pageSize / 2);
          continue;
        }
        if (answer.kind !== 'answer') return { kind: 'failed', message: answer.message };
        let page: ParsedPage;
        try {
          page = parseSummaryPage(answer.value, siteUrl);
        } catch (error) {
          return failedFrom(error);
        }
        items.push(...page.items);
        for (const project of page.projects) projects.set(project.key, project);
        await onPage?.({ items: page.items, projects: page.projects });
        if (page.nextPage === undefined) break;
        nextPageToken = page.nextPage;
      }
      return { kind: 'rows', items, projects: [...projects.values()] };
    },

    async readSiteUrl(cloudId): Promise<SiteRead> {
      const answer = await connector.call('searchJiraIssuesUsingJql', {
        cloudId,
        jql: NO_ROWS_JQL,
        maxResults: 1,
      });
      if (answer.kind !== 'answer') return { kind: 'failed', message: answer.message };
      try {
        const siteUrl = parseSearchSiteUrl(answer.value) ?? (await siteUrlOf(cloudId));
        if (siteUrl !== undefined) return { kind: 'site', siteUrl };
        return {
          kind: 'failed',
          message: `No Jira site the signed-in account reaches is ${cloudId}.`,
        };
      } catch (error) {
        return failedFrom(error);
      }
    },

    readAccessibleSites,

    async currentAccountId() {
      const read = await readAccountId(connector);
      if (read.kind === 'failed') {
        throw new Error(`Could not read the signed-in Atlassian account: ${read.message}`);
      }
      return read.accountId;
    },

    async readSignedInPerson(): Promise<SignedInPersonRead> {
      const sites = await readAccessibleSites();
      if (sites.kind === 'failed') return sites;
      const [siteUrl] = sites.siteUrls;
      if (siteUrl === undefined) return { kind: 'failed', message: NO_JIRA_SITE };
      const answer = await connector.call('executeRead', {
        name: 'getJiraCurrentUser',
        cloudId: siteUrl,
        inputs: {},
      });
      if (answer.kind !== 'answer') return { kind: 'failed', message: answer.message };
      try {
        const data = readRecord(readRecord(answer.value, 'answer').data, 'data');
        const emailAddress = readOptional(data.emailAddress, 'data.emailAddress', readString);
        if (emailAddress === undefined || emailAddress.trim() === '') {
          return { kind: 'failed', message: NO_EMAIL };
        }
        return { kind: 'person', person: { ...readUser(data, 'data'), emailAddress } };
      } catch (error) {
        return failedFrom(error);
      }
    },

    readProjectConfiguration: (siteUrl, projectKey) =>
      readProjectConfiguration(connector, { siteUrl, projectKey }),

    async readLinkTypes(siteUrl): Promise<LinkTypesRead> {
      const answer = await connector.call('executeRead', {
        name: 'listJiraIssueLinkTypes',
        cloudId: siteUrl,
        inputs: {},
      });
      if (answer.kind !== 'answer') return { kind: 'failed', message: answer.message };
      try {
        return { kind: 'link-types', linkTypes: parseLinkTypes(answer.value) };
      } catch (error) {
        return failedFrom(error);
      }
    },
  };
}

interface ParsedPage extends SummaryPage {
  nextPage?: string;
}

function parseSummaryPage(answer: unknown, siteUrl: string): ParsedPage {
  const { nodes, nextPage } = parseIssueNodes(answer, siteUrl);
  const rows = nodes.map((node, index) => parseSummary(node, `issues.nodes[${index}]`));
  return {
    items: rows.map((row) => row.item),
    projects: [...new Map(rows.map((row) => [row.project.key, row.project])).values()],
    nextPage,
  };
}

const JIRA_PRODUCT_ID = 'jira';

/** The URL of each resource that lists Jira among its products, and the cloud id of each that names one. */
function parseJiraSites(
  answer: unknown,
): Pick<Extract<AccessibleSitesRead, { kind: 'sites' }>, 'siteUrls' | 'cloudIds'> {
  const sites = parseSites(answer).filter(({ productIds }) => productIds.includes(JIRA_PRODUCT_ID));
  return {
    siteUrls: sites.map(({ siteUrl }) => siteUrl),
    cloudIds: Object.fromEntries(
      sites.flatMap(({ siteUrl, cloudId }) => (cloudId === undefined ? [] : [[siteUrl, cloudId]])),
    ),
  };
}

function parseSites(answer: unknown) {
  const data = readRecord(readRecord(answer, 'answer').data, 'data');
  return readList(data.resources, 'data.resources', (value, path) => {
    const resource = readRecord(value, path);
    const productIds = readList(resource.products, `${path}.products`, (product, productPath) =>
      readString(readRecord(product, productPath).id, `${productPath}.id`),
    );
    return {
      cloudId: readOptional(resource.cloudId, `${path}.cloudId`, readString),
      siteUrl: readOrigin(resource.url, `${path}.url`),
      productIds,
    };
  });
}

function parseLinkTypes(answer: unknown): LinkType[] {
  const data = readRecord(readRecord(answer, 'answer').data, 'data');
  return readList(data.issueLinkTypes, 'data.issueLinkTypes', (value, path) => {
    const linkType = readRecord(value, path);
    return {
      ...readNamed(linkType, path),
      inward: readString(linkType.inward, `${path}.inward`),
      outward: readString(linkType.outward, `${path}.outward`),
    };
  });
}

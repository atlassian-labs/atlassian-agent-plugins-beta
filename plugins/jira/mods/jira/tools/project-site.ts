import { firstLine } from '../message';
import { parseSiteSpelling, type WorkItemStore } from '../store/index';
import { refused, type Refused, type Unavailable } from './outcome';

/** What `site` says on every tool that takes a project key. */
export const SITE_INPUT =
  'The Jira site the project is on, as a URL or a hostname such as example.atlassian.net, where the user gave one, such as in a link. Leave it out otherwise: the tool finds the site, or has the user choose it.';

type ProjectSite =
  { kind: 'on-site'; siteUrl: string } | { kind: 'undecided' } | Refused | Unavailable;

/** The site a project is on: the one the call names, else the one site the project is stored on. Undecided where the call names none and the project is stored on no site or on several. */
export async function siteOfProject(
  store: Pick<WorkItemStore, 'sitesOfProject' | 'resolveSite'>,
  projectKey: string,
  { named, retry }: { named: string | undefined; retry: string },
): Promise<ProjectSite> {
  const spelling = named?.trim() ?? '';
  if (spelling === '') {
    const [siteUrl, ...otherSiteUrls] = await store.sitesOfProject(projectKey);
    const isDecided = siteUrl !== undefined && otherSiteUrls.length === 0;
    return isDecided ? { kind: 'on-site', siteUrl } : { kind: 'undecided' };
  }
  if (parseSiteSpelling(spelling) === undefined) {
    return refused(
      'invalid',
      `"${spelling}" is not a Jira site.`,
      'Pass a URL or a hostname such as example.atlassian.net, or leave `site` out.',
    );
  }
  const site = await store.resolveSite(spelling);
  if (site.kind === 'resolved') return { kind: 'on-site', siteUrl: site.siteUrl };
  return {
    kind: 'unavailable',
    cause: 'connector',
    message: `The site ${spelling} could not be found. The lookup failed with: ${firstLine(site.message)}`,
    steps: [],
    next: `Check the \`site\` input, and that the Atlassian connector is connected with /mcp, then ${retry}.`,
  };
}

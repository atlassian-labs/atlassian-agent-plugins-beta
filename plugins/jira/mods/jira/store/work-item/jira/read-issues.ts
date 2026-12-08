import type { WorkItemReference } from '../model/work-item-reference.js';
import type { Connector } from './connector.js';

/** The view that answers every field asked for, with the ids the store keeps. */
const FULL_VIEW = 'full';

/** Run by name: the tool of the same name answers the payload of its widget, which has no type hierarchy level, project key or update time in any view. */
export function readIssue(
  connector: Connector,
  { siteUrl, key }: WorkItemReference,
  fields: readonly string[],
) {
  return connector.call('executeRead', {
    name: 'getJiraIssue',
    cloudId: siteUrl,
    inputs: { issueIdOrKey: key, fields },
    view: FULL_VIEW,
  });
}

/** Run by name, for the reason `readIssue` is. */
export function searchIssues(
  connector: Connector,
  siteUrl: string,
  inputs: { jql: string; fields: readonly string[]; maxResults: number; nextPageToken?: string },
) {
  return connector.call('executeRead', {
    name: 'searchJiraIssuesUsingJql',
    cloudId: siteUrl,
    inputs,
    view: FULL_VIEW,
  });
}

import type { WorkItemReference } from './model/work-item-reference.js';

/** The item's page in Jira. */
export function browseUrl(reference: WorkItemReference): string {
  return `${reference.siteUrl}/browse/${reference.key}`;
}

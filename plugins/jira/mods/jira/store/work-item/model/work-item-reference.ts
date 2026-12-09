/** Points at a stored work item. Everything outside the store holds this, never content. */
export interface WorkItemReference {
  /** The site's origin, https://<tenant>.atlassian.net. */
  siteUrl: string;
  /** PROJ-123. Changes if the item is moved to another project. */
  key: string;
}

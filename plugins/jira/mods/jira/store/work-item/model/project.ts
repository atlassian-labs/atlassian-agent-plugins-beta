import type { Named } from './named.js';

export interface Project {
  siteUrl: string;
  /** The part of a work item's key before the last "-". */
  key: string;
  id: string;
  name: string;
  /** Jira's project type, such as "software" or "service_desk". */
  typeKey: string;
  /** A team-managed project has its own work types and fields. */
  isTeamManaged: boolean;
  category?: Named;
}

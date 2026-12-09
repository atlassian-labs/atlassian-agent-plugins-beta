import type { Clock } from './clock.js';
import type { StoreFiles } from './files/store-files.js';
import type { WorkItemFiles } from './files/work-item-files.js';
import type { JiraReader } from './jira/jira-reader.js';

export interface StoreContext {
  reader: JiraReader;
  files: StoreFiles;
  workItems: WorkItemFiles;
  clock: Clock;
  /** The store's directory, such as ~/.jira/jira-workflows. */
  root: string;
}

import type { EngineInterface } from 'claude-code';

import { createConnectorJiraReader } from '../jira/connector-jira-reader.js';
import type { JiraReader } from '../jira/jira-reader.js';
import { sessionConnector } from './session-connector';

export function sessionJiraReader($: EngineInterface): JiraReader {
  return createConnectorJiraReader(sessionConnector($));
}

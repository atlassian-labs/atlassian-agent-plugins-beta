import type { EngineInterface } from 'claude-code';

import { createConnectorPullRequestWriter } from '../jira/connector-pull-request-writer.js';
import type { PullRequestWriter } from '../jira/pull-request-writer.js';
import { sessionConnector } from './session-connector';

export function sessionPullRequestWriter($: EngineInterface): PullRequestWriter {
  return createConnectorPullRequestWriter(sessionConnector($));
}

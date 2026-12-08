import type { EngineInterface } from 'claude-code';

import { type Connector, createConnector } from '../jira/connector.js';

let connector: Connector | undefined;

/** One connector a session, so it keeps the server's name. */
export function sessionConnector($: EngineInterface): Connector {
  connector ??= createConnector($);
  return connector;
}

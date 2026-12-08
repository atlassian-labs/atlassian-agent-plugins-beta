import { isRecord } from '../is-record.js';

/** The slice of the mod host's `$` the store reaches the Atlassian connector through. */
export interface ConnectorHost {
  mcp: {
    call(server: string, tool: string, args: Record<string, unknown>): Promise<McpCallResult>;
    connect(server: string): Promise<McpConnectResult>;
  };
}

/** `$.mcp.connect`'s answer: the server's name `mcp.call` takes, or why it is not connected. */
type McpConnectResult =
  | { isConnected: true; server: string }
  | { isConnected: false; reason: McpConnectRefusal; message: string };

type McpConnectRefusal = 'unlisted' | 'unapproved' | 'disabled' | 'policy' | 'auth' | 'failed';

interface McpCallResult {
  content: readonly { type: string; text?: string }[];
  isError: boolean;
}

type ConnectorTool =
  | 'searchJiraIssuesUsingJql'
  | 'atlassianUserInfo'
  | 'getAccessibleAtlassianResources'
  | 'executeRead'
  | 'executeWrite'
  | 'createJiraIssue'
  | 'editJiraIssue'
  | 'transitionJiraIssue'
  | 'addOrEditJiraIssueComment';

type ConnectorValue = { kind: 'answer'; value: unknown };

/** `statusCode` is Jira's; an error raised before Jira was reached has none. */
type ConnectorError = { kind: 'error'; message: string; statusCode?: number };

type ConnectorAnswer = ConnectorValue | ConnectorError | { kind: 'not-json'; message: string };

export interface Connector {
  call(tool: ConnectorTool, args: Record<string, unknown>): Promise<ConnectorAnswer>;
}

const QUOTED_TEXT_LIMIT = 200;

/** The server's key in the plugin's own manifest (`mcpServers`); the host answers with the name `mcp.call` takes. */
const MANIFEST_SERVER_KEY = 'atlassian';

/** What the user can do about a server the host left unconnected, by the host's reason. */
const NOT_CONNECTED: Record<McpConnectRefusal, string> = {
  auth: 'The Atlassian connector is waiting for you to sign in. Run /mcp, choose the Atlassian server and sign in, then retry.',
  unapproved:
    'The Atlassian connector was refused: its server is not approved. Run /mcp, approve the Atlassian server, then retry.',
  disabled:
    'The Atlassian connector was refused: its server is turned off. Run /mcp, turn the Atlassian server on, then retry.',
  policy:
    "The Atlassian connector was refused by your organization's MCP policy. Ask your administrator to allow the Atlassian server.",
  failed:
    'The Atlassian connector failed to connect. Run /mcp to see the Atlassian server, reconnect it, then retry.',
  unlisted:
    'The Atlassian connector is not declared in this session: the Jira plugin did not load its server. Reload plugins or restart the session, then retry.',
};

/** Asks the host for the connector's server on first use and keeps its name once connected. */
export function createConnector(host: ConnectorHost): Connector {
  let server: string | undefined;
  return {
    async call(tool, args) {
      try {
        const found = server ?? (await connect(host));
        if (typeof found !== 'string') return found;
        server = found;
        return answerOf(tool, await host.mcp.call(found, tool, args));
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return { kind: 'error', message: `The Atlassian connector's ${tool} failed: ${reason}` };
      }
    },
  };
}

/** The connected server's name, or the error that says why the host left it unconnected. */
async function connect(host: ConnectorHost): Promise<string | ConnectorAnswer> {
  const result = await host.mcp.connect(MANIFEST_SERVER_KEY);
  if (result.isConnected) return result.server;
  return { kind: 'error', message: `${NOT_CONNECTED[result.reason]} (${result.message})` };
}

function answerOf(tool: ConnectorTool, result: McpCallResult): ConnectorAnswer {
  const text = result.content.map((block) => block.text ?? '').join('');
  const reading = readConnectorText(text);
  if (reading.kind === 'error') return reading;
  if (result.isError) return { kind: 'error', message: text };
  if (reading.kind === 'not-json') {
    return {
      kind: 'not-json',
      message: `The Atlassian connector's ${tool} answered text that is not JSON: ${text.slice(0, QUOTED_TEXT_LIMIT)}`,
    };
  }
  return reading;
}

export type ConnectorText = ConnectorValue | ConnectorError | { kind: 'not-json' };

/** A connector answer's text: its JSON, or the `{ error: true }` envelope it carries for a failed call. */
export function readConnectorText(text: string): ConnectorText {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { kind: 'not-json' };
  }
  if (!isRecord(value) || value.error !== true) return { kind: 'answer', value };
  const message = typeof value.message === 'string' ? value.message : text;
  const statusCode = typeof value.statusCode === 'number' ? value.statusCode : undefined;
  return { kind: 'error', message, statusCode };
}

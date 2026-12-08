import { isRecord } from '../is-record.js';
import type { Project } from '../model/project.js';
import type { WorkItemReference } from '../model/work-item-reference.js';
import type { ParentChange, WrittenWorkItem } from '../work-item-store.js';
import { WORK_ITEM_KEY } from '../work-item-key.js';
import { type ConnectorText, readConnectorText } from './connector.js';
import { ResponseShapeError } from './parse-fields.js';
import { parseIssueNodes } from './parse-issue-nodes.js';
import { parseLocation } from './parse-work-item-header.js';
import { parseWrittenWorkItem } from './parse-written-work-item.js';

/** Matches each connector tool whose call changes what the store should hold, and any other MCP server's tool of the same name. */
export const STORE_FEEDING_TOOL =
  /^mcp__.+__(getJiraIssue|searchJiraIssuesUsingJql|createJiraIssue|editJiraIssue|transitionJiraIssue|addOrEditJiraIssueComment|executeWrite)$/;

type Arguments = Readonly<Record<string, unknown>>;

export interface AgentCall {
  /** The full tool name, `mcp__<server>__<tool>`. */
  tool: string;
  arguments: Arguments;
  /** The connector's answer as the agent read it. */
  responseText: string;
}

export type AgentCallEffect =
  /** The one item the agent asked for, which a search's rows are not. */
  | { kind: 'read'; reference: WorkItemReference }
  | { kind: 'reread'; siteUrl: string; keys: readonly string[] }
  /** Keys whose site the call does not name. */
  | { kind: 'reread-by-key'; keys: readonly string[] }
  | { kind: 'written'; item: WrittenWorkItem; project: Project; parentChange: ParentChange }
  /** The call changed no work item, or failed. */
  | { kind: 'none' }
  | { kind: 'unreadable'; message: string };

type ParentMention =
  | { kind: 'unchanged' }
  | { kind: 'cleared' }
  | { kind: 'set'; key: string }
  /** The call named a parent in a shape whose key cannot be read, such as by id. */
  | { kind: 'unreadable' };

type SuccessfulReading = Exclude<ConnectorText, { kind: 'error' }>;

/** `executeWrite` runs an operation by name, with the operation's own arguments in `inputs`. */
const EXECUTE_WRITE = 'executeWrite';
const BROWSE_PATH = /^\/browse\/([^/]+)$/;

export function parseAgentCall(call: AgentCall): AgentCallEffect {
  const reading = readConnectorText(call.responseText);
  if (reading.kind === 'error') return { kind: 'none' };
  const operation = operationOf(call);
  if (operation === undefined) return { kind: 'none' };
  try {
    return effectOf(operation.name, operation.arguments, reading);
  } catch (error) {
    if (error instanceof ResponseShapeError) return { kind: 'unreadable', message: error.message };
    throw error;
  }
}

function operationOf(call: AgentCall): { name: string; arguments: Arguments } | undefined {
  const name = STORE_FEEDING_TOOL.exec(call.tool)?.[1];
  if (name === undefined) return undefined;
  if (name !== EXECUTE_WRITE) return { name, arguments: call.arguments };
  const { name: operation, inputs } = call.arguments;
  if (typeof operation !== 'string' || !isRecord(inputs)) return undefined;
  return { name: operation, arguments: inputs };
}

function effectOf(operation: string, args: Arguments, reading: SuccessfulReading): AgentCallEffect {
  switch (operation) {
    case 'getJiraIssue':
      return readItem(jsonOf(reading));
    case 'searchJiraIssuesUsingJql':
      return returnedKeys(jsonOf(reading));
    case 'createJiraIssue':
      return written(jsonOf(reading), parentMentionOf([args, args.additional_fields]));
    case 'editJiraIssue':
      return written(jsonOf(reading), parentMentionOf([args.fields, args.additional_fields]));
    case 'transitionJiraIssue':
      return written(jsonOf(reading), { kind: 'unchanged' });
    case 'addOrEditJiraIssueComment':
      return commentedItem(args.issueIdOrKey);
    case 'createJiraIssueLink':
      return linkedItems(args);
    default:
      return { kind: 'none' };
  }
}

function jsonOf(reading: SuccessfulReading): unknown {
  if (reading.kind === 'not-json') throw new ResponseShapeError('answer', 'JSON');
  return reading.value;
}

function readItem(answer: unknown): AgentCallEffect {
  const { nodes } = parseIssueNodes(answer);
  const [node] = nodes;
  if (node === undefined) return { kind: 'none' };
  return rereadByKey(nodes) ?? { kind: 'read', reference: parseLocation(node, 'issues.nodes[0]') };
}

/** The reread of the items an answer names by key alone; undefined where its first names its site. */
function rereadByKey(nodes: readonly unknown[]): AgentCallEffect | undefined {
  const [first] = nodes;
  if (!isRecord(first) || first.webUrl !== undefined) return undefined;
  const keys = nodes.flatMap((node) =>
    isRecord(node) && typeof node.key === 'string' ? [node.key] : [],
  );
  return keys.length === 0 ? { kind: 'none' } : { kind: 'reread-by-key', keys };
}

function returnedKeys(answer: unknown): AgentCallEffect {
  const nodes = parseIssueNodes(answer).nodes;
  const byKey = rereadByKey(nodes);
  if (byKey !== undefined) return byKey;
  const locations = nodes.map((node, index) => parseLocation(node, `issues.nodes[${index}]`));
  const [first] = locations;
  if (first === undefined) return { kind: 'none' };
  return { kind: 'reread', siteUrl: first.siteUrl, keys: locations.map(({ key }) => key) };
}

function written(answer: unknown, parent: ParentMention): AgentCallEffect {
  const { nodes } = parseIssueNodes(answer);
  const byKey = rereadByKey(nodes);
  if (byKey !== undefined) return byKey;
  const parse = parseWrittenWorkItem(answer);
  if (parse.kind === 'unreadable') return rereadOfNamed(nodes[0]) ?? parse;
  const { item, project } = parse;
  if (parent.kind === 'unreadable')
    return { kind: 'reread', siteUrl: item.siteUrl, keys: [item.key] };
  const parentChange: ParentChange =
    parent.kind === 'set'
      ? { kind: 'set', parent: { siteUrl: item.siteUrl, key: parent.key } }
      : parent;
  return { kind: 'written', item, project, parentChange };
}

/** The reread of a written item whose answer names it and its site but not what the store keeps. */
function rereadOfNamed(node: unknown): AgentCallEffect | undefined {
  if (!isRecord(node) || typeof node.key !== 'string' || typeof node.webUrl !== 'string') {
    return undefined;
  }
  const { siteUrl, key } = parseLocation(node, 'issues.nodes[0]');
  return { kind: 'reread', siteUrl, keys: [key] };
}

/** The first of these argument records to mention `parent` decides. */
function parentMentionOf(holders: readonly unknown[]): ParentMention {
  const holder = holders.find((value) => isRecord(value) && Object.hasOwn(value, 'parent'));
  if (!isRecord(holder)) return { kind: 'unchanged' };
  const parent = holder.parent;
  if (parent === null) return { kind: 'cleared' };
  const key = isRecord(parent) ? parent.key : parent;
  if (typeof key === 'string' && WORK_ITEM_KEY.test(key)) return { kind: 'set', key };
  return { kind: 'unreadable' };
}

function commentedItem(issueIdOrKey: unknown): AgentCallEffect {
  if (typeof issueIdOrKey !== 'string') return { kind: 'none' };
  if (WORK_ITEM_KEY.test(issueIdOrKey)) return { kind: 'reread-by-key', keys: [issueIdOrKey] };
  const browsed = URL.canParse(issueIdOrKey) ? browsedItem(new URL(issueIdOrKey)) : undefined;
  if (browsed !== undefined) return { kind: 'reread', ...browsed };
  return {
    kind: 'unreadable',
    message: `The comment names its work item as "${issueIdOrKey}", which is neither a key nor a /browse/ URL, so the item was not brought up to date.`,
  };
}

function browsedItem(url: URL): { siteUrl: string; keys: string[] } | undefined {
  const key = BROWSE_PATH.exec(url.pathname)?.[1];
  if (key === undefined || !WORK_ITEM_KEY.test(key)) return undefined;
  return { siteUrl: url.origin, keys: [key] };
}

function linkedItems({ inwardIssue, outwardIssue }: Arguments): AgentCallEffect {
  const keys = [inwardIssue, outwardIssue].filter(
    (key): key is string => typeof key === 'string' && WORK_ITEM_KEY.test(key),
  );
  return keys.length === 0 ? { kind: 'none' } : { kind: 'reread-by-key', keys };
}

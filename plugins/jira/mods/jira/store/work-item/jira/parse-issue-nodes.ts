import { isRecord } from '../is-record.js';
import {
  readList,
  readOptional,
  readOrigin,
  readRecord,
  readString,
  ResponseShapeError,
} from './parse-fields.js';

interface IssueNodes {
  nodes: readonly unknown[];
  /** The cursor of the next page; absent on the last. */
  nextPage?: string;
}

/** The nodes of either envelope: `{ issues: { nodes, pageInfo } }`, or `{ data }` holding one record or a list under `issues`, each given its page on `siteUrl`. */
export function parseIssueNodes(answer: unknown, siteUrl?: string): IssueNodes {
  const top = readRecord(answer, 'answer');
  if (isRecord(top.issues)) return listedNodes(top.issues);
  if (!isRecord(top.data)) throw new ResponseShapeError('issues or data', 'an object');
  const { nodes, nextPage } = dataNodes(top.data);
  const located = nodes.map((node) => withWebUrl(node, siteUrl));
  return nextPage === undefined ? { nodes: located } : { nodes: located, nextPage };
}

function listedNodes(issues: Record<string, unknown>): IssueNodes {
  const nodes = readList(issues.nodes, 'issues.nodes', (node) => node);
  const pageInfo = readOptional(issues.pageInfo, 'issues.pageInfo', readRecord);
  if (pageInfo?.hasNextPage !== true) return { nodes };
  return { nodes, nextPage: readString(pageInfo.endCursor, 'issues.pageInfo.endCursor') };
}

function dataNodes(data: Record<string, unknown>): IssueNodes {
  if (data.issues === undefined) return { nodes: [data] };
  const nodes = readList(data.issues, 'data.issues', (node) => node);
  if (data.isLast === true || data.nextPageToken === undefined) return { nodes };
  return { nodes, nextPage: readString(data.nextPageToken, 'data.nextPageToken') };
}

function withWebUrl(node: unknown, siteUrl: string | undefined): unknown {
  if (siteUrl === undefined || !isRecord(node) || node.webUrl !== undefined) return node;
  if (typeof node.key !== 'string') return node;
  return { ...node, webUrl: `${siteUrl}/browse/${node.key}` };
}

/** The site a search ran on: the origin of the `webUrl` beside its rows; undefined for the `{ data }` envelope, which carries none. */
export function parseSearchSiteUrl(answer: unknown): string | undefined {
  const { issues } = readRecord(answer, 'answer');
  return isRecord(issues) ? readOrigin(issues.webUrl, 'issues.webUrl') : undefined;
}

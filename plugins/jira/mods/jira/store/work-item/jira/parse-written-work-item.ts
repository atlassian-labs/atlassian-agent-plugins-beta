import type { Project } from '../model/project.js';
import type { WrittenWorkItem } from '../work-item-store.js';
import { ResponseShapeError } from './parse-fields.js';
import { parseIssueNodes } from './parse-issue-nodes.js';
import { parseHeader } from './parse-work-item-header.js';

export type WrittenWorkItemParse =
  | { kind: 'written'; item: WrittenWorkItem; project: Project }
  | { kind: 'unreadable'; message: string };

/** What `createJiraIssue`, `editJiraIssue` or `transitionJiraIssue` answered, as parsed JSON; `siteUrl` is the site written to, for an answer that names none. */
export function parseWrittenWorkItem(answer: unknown, siteUrl?: string): WrittenWorkItemParse {
  try {
    const [node] = parseIssueNodes(answer, siteUrl).nodes;
    if (node === undefined) throw new ResponseShapeError('issues.nodes', 'a list of one work item');
    const { header, project } = parseHeader(node, 'issues.nodes[0]');
    return { kind: 'written', item: header, project };
  } catch (error) {
    if (error instanceof ResponseShapeError) return { kind: 'unreadable', message: error.message };
    throw error;
  }
}

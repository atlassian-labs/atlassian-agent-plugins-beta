import type { Transition } from '../model/transition.js';
import type { WorkItemReference } from '../model/work-item-reference.js';
import { isRecord } from '../is-record.js';
import type { Connector } from './connector.js';
import type {
  CommentWrite,
  JiraWriter,
  LinkWrite,
  TransitionsRead,
  WorkItemDraft,
  Write,
} from './jira-writer.js';
import {
  failedFrom,
  readList,
  readRecord,
  readStatusCategory,
  readString,
  ResponseShapeError,
} from './parse-fields.js';
import { parseIssueNodes } from './parse-issue-nodes.js';
import { parseWrittenWorkItem } from './parse-written-work-item.js';
import { readAccountId } from './read-account-id.js';
import { readIssue } from './read-issues.js';

type ConnectorAnswer = Awaited<ReturnType<Connector['call']>>;

const TOO_MANY_REQUESTS = 429;

/** The fields a written item's header is read from. */
const HEADER_FIELDS = [
  'summary',
  'issuetype',
  'status',
  'priority',
  'assignee',
  'project',
  'updated',
];

export function createConnectorJiraWriter(connector: Connector): JiraWriter {
  /** The item a write left: from the write's answer, else from a read of it where the answer leaves out what the store keeps. */
  async function writtenBy(
    answer: ConnectorAnswer,
    { siteUrl, key }: { siteUrl: string; key?: string },
  ): Promise<Write> {
    if (answer.kind !== 'answer') return notWritten(answer);
    const written = parseWrittenWorkItem(answer.value, siteUrl);
    if (written.kind === 'written') return written;
    const writtenKey = key ?? keyOf(answer.value);
    if (writtenKey === undefined) return unreadable(written.message);
    const read = await readIssue(connector, { siteUrl, key: writtenKey }, HEADER_FIELDS);
    if (read.kind !== 'answer') return unreadable(read.message);
    const reread = parseWrittenWorkItem(read.value, siteUrl);
    return reread.kind === 'written' ? reread : unreadable(reread.message);
  }

  return {
    signedInAccountId: () => readAccountId(connector),

    async listTransitions(reference): Promise<TransitionsRead> {
      const answer = await connector.call('executeRead', {
        name: 'listJiraIssueTransitions',
        cloudId: reference.siteUrl,
        inputs: { issueIdOrKey: reference.key },
      });
      if (answer.kind !== 'answer') return { kind: 'failed', message: answer.message };
      try {
        return { kind: 'transitions', transitions: parseTransitions(answer.value) };
      } catch (error) {
        return failedFrom(error);
      }
    },

    async assign(reference, accountId): Promise<Write> {
      // The connector answers success and assigns nobody where the account id is a bare string.
      const answer = await connector.call('editJiraIssue', {
        ...issueOf(reference),
        fields: { assignee: { accountId } },
      });
      const write = await writtenBy(answer, reference);
      if (write.kind !== 'written' || write.item.assignee?.accountId === accountId) return write;
      return {
        kind: 'failed',
        message: `Jira answered the change, but ${reference.key} is not assigned to the account.`,
      };
    },

    async transition(reference, transitionId): Promise<Write> {
      const answer = await connector.call('transitionJiraIssue', {
        ...issueOf(reference),
        transitionId,
      });
      return writtenBy(answer, reference);
    },

    async comment(reference, body): Promise<CommentWrite> {
      const answer = await connector.call('addOrEditJiraIssueComment', {
        ...issueOf(reference),
        commentBody: body,
        contentFormat: 'markdown',
      });
      if (answer.kind !== 'answer') return notWritten(answer);
      const commentId = commentIdOf(answer.value);
      return commentId === undefined ? { kind: 'commented' } : { kind: 'commented', commentId };
    },

    async create(draft: WorkItemDraft): Promise<Write> {
      const answer = await connector.call('createJiraIssue', {
        cloudId: draft.siteUrl,
        projectKey: draft.projectKey,
        issueType: draft.workType,
        summary: draft.summary,
        description: draft.description,
        contentFormat: 'markdown',
        ...(draft.parentKey === undefined ? {} : { parent: draft.parentKey }),
        ...(Object.keys(draft.fields).length === 0 ? {} : { additional_fields: draft.fields }),
      });
      return writtenBy(answer, { siteUrl: draft.siteUrl });
    },

    async linkBlocking(siteUrl, link): Promise<LinkWrite> {
      // The connector reads a link from inwardIssue to outwardIssue in the type's outward wording.
      const answer = await connector.call('executeWrite', {
        name: 'createJiraIssueLink',
        cloudId: siteUrl,
        inputs: {
          linkType: link.linkTypeName,
          inwardIssue: link.blockerKey,
          outwardIssue: link.blockedKey,
        },
      });
      return answer.kind === 'answer' ? { kind: 'linked' } : notWritten(answer);
    },
  };
}

function issueOf(reference: WorkItemReference) {
  return { cloudId: reference.siteUrl, issueIdOrKey: reference.key };
}

function parseTransitions(answer: unknown): Transition[] {
  const data = readRecord(readRecord(answer, 'answer').data, 'data');
  return readList(data.transitions, 'data.transitions', (value, path) => {
    const transition = readRecord(value, path);
    const to = readRecord(transition.to, `${path}.to`);
    const category = readRecord(to.statusCategory, `${path}.to.statusCategory`).key;
    return {
      id: readString(transition.id, `${path}.id`),
      name: readString(transition.name, `${path}.name`),
      to: {
        name: readString(to.name, `${path}.to.name`),
        category: readStatusCategory(category, `${path}.to.statusCategory.key`),
      },
    };
  });
}

/** The new comment's id, where the answer's `data` names one. */
function commentIdOf(answer: unknown): string | undefined {
  const data = isRecord(answer) && isRecord(answer.data) ? answer.data : {};
  return typeof data.commentId === 'string' ? data.commentId : undefined;
}

/** The key of the one item a write's answer names; undefined where it names none. */
function keyOf(answer: unknown): string | undefined {
  try {
    const [node] = parseIssueNodes(answer).nodes;
    return isRecord(node) && typeof node.key === 'string' ? node.key : undefined;
  } catch (error) {
    if (error instanceof ResponseShapeError) return undefined;
    throw error;
  }
}

function unreadable(reason: string): Write {
  return {
    kind: 'failed',
    message: `Jira took the change, but what it left could not be read. ${reason}`,
  };
}

function notWritten(answer: Exclude<ConnectorAnswer, { kind: 'answer' }>): {
  kind: 'refused' | 'failed';
  message: string;
} {
  const isRefused = answer.kind === 'error' && isRefusal(answer.statusCode);
  return { kind: isRefused ? 'refused' : 'failed', message: answer.message };
}

/** Jira's own 4xx is a change it will not make; a call that never reached Jira has no status code. */
function isRefusal(statusCode: number | undefined): boolean {
  if (statusCode === undefined || statusCode === TOO_MANY_REQUESTS) return false;
  return statusCode >= 400 && statusCode < 500;
}

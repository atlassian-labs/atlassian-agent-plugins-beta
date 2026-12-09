import type { Attachment } from '../model/attachment.js';
import type { Comment } from '../model/comment.js';
import type { RichText } from '../model/rich-text.js';
import type { WorkItemReference } from '../model/work-item-reference.js';
import type { FullRead, ReadWorkItem } from './jira-reader.js';
import {
  readList,
  readNamed,
  readNumber,
  readOptional,
  readRecord,
  readString,
  readUser,
  ResponseShapeError,
} from './parse-fields.js';
import { parseHeader, parseLinks, parseReference } from './parse-work-item-header.js';

/** One `getJiraIssue` node read with the full field list. */
export function parseFullRead(node: unknown, path: string): Extract<FullRead, { kind: 'item' }> {
  const { header, project, fields } = parseHeader(node, path);
  const at = (field: string) => `${path}.fields.${field}`;
  const toReference = (value: unknown, referencePath: string) =>
    parseReference(value, referencePath, header.siteUrl);
  const parent = readOptional(fields.parent, at('parent'), toReference);
  const subtasks = readList(fields.subtasks, at('subtasks'), toReference);
  const links = parseLinks(fields.issuelinks, at('issuelinks'), header.siteUrl);
  const comments = readOptional(fields.comment, at('comment'), readRecord);
  const item: ReadWorkItem = {
    ...header,
    detail: 'full',
    parent,
    description: readOptional(fields.description, at('description'), readRichText),
    statusCategoryChangedAt: readOptional(
      fields.statuscategorychangedate,
      at('statuscategorychangedate'),
      readString,
    ),
    resolution: readOptional(fields.resolution, at('resolution'), readNamed),
    resolvedAt: readOptional(fields.resolutiondate, at('resolutiondate'), readString),
    reporter: readOptional(fields.reporter, at('reporter'), readUser),
    creator: readOptional(fields.creator, at('creator'), readUser),
    subtasks,
    links,
    labels: readList(fields.labels, at('labels'), readString),
    components: readList(fields.components, at('components'), readNamed),
    fixVersions: readList(fields.fixVersions, at('fixVersions'), readNamed),
    affectsVersions: readList(fields.versions, at('versions'), readNamed),
    dueDate: readOptional(fields.duedate, at('duedate'), readString),
    createdAt: readString(fields.created, at('created')),
    attachments: readList(fields.attachment, at('attachment'), readAttachment),
    commentTotal: comments === undefined ? 0 : readNumber(comments.total, at('comment.total')),
  };
  const namedItems: WorkItemReference[] = [
    ...(parent === undefined ? [] : [parent]),
    ...subtasks,
    ...links.map((link) => link.item),
  ];
  const recentComments = readList(comments?.comments, at('comment.comments'), readComment);
  return { kind: 'item', item, project, namedItems, recentComments };
}

// The connector answers markdown, with any node markdown cannot express inline as a `<custom>` tag.
function readRichText(value: unknown, path: string): RichText {
  return { format: 'markdown', text: readString(value, path) };
}

function readAttachment(value: unknown, path: string): Attachment {
  const record = readRecord(value, path);
  return {
    id: readString(record.id, `${path}.id`),
    filename: readString(record.filename, `${path}.filename`),
    mimeType: readString(record.mimeType, `${path}.mimeType`),
    size: readNumber(record.size, `${path}.size`),
    author: readOptional(record.author, `${path}.author`, readUser),
    createdAt: readString(record.created, `${path}.created`),
  };
}

function readComment(value: unknown, path: string): Comment {
  const record = readRecord(value, path);
  const createdAt = readString(record.created, `${path}.created`);
  return {
    id: readString(record.id, `${path}.id`),
    parentId: readOptional(record.parentId, `${path}.parentId`, readId),
    author: readOptional(record.author, `${path}.author`, readUser),
    body: readRichText(record.body, `${path}.body`),
    createdAt,
    // A comment never edited carries no update time.
    updatedAt: readOptional(record.updated, `${path}.updated`, readString) ?? createdAt,
  };
}

// Jira's REST API gives a reply's parent comment id as a number.
function readId(value: unknown, path: string): string {
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value;
  throw new ResponseShapeError(path, 'an id');
}

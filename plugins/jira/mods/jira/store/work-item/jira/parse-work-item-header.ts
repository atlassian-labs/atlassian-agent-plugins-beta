import type { Project } from '../model/project.js';
import type { WorkItemSummary } from '../model/work-item.js';
import type { WorkItemLink } from '../model/work-item-link.js';
import type { WorkItemReference } from '../model/work-item-reference.js';
import type { WrittenWorkItem } from '../work-item-store.js';
import {
  readLinkedStatus,
  readList,
  readNamed,
  readOptional,
  readOrigin,
  readRecord,
  readString,
  readStatus,
  readUser,
  readWorkItemType,
} from './parse-fields.js';

interface ParsedHeader {
  /** The header without its parent, which a write's response does not carry. */
  header: WrittenWorkItem;
  project: Project;
  fields: Record<string, unknown>;
}

export function parseHeader(node: unknown, path: string): ParsedHeader {
  const record = readRecord(node, path);
  const { siteUrl, key } = parseLocation(node, path);
  const fieldsPath = `${path}.fields`;
  const fields = readRecord(record.fields, fieldsPath);
  const header: WrittenWorkItem = {
    siteUrl,
    key,
    id: readString(record.id, `${path}.id`),
    summary: readString(fields.summary, `${fieldsPath}.summary`),
    type: readWorkItemType(fields.issuetype, `${fieldsPath}.issuetype`),
    status: readStatus(fields.status, `${fieldsPath}.status`),
    priority: readOptional(fields.priority, `${fieldsPath}.priority`, readNamed),
    assignee: readOptional(fields.assignee, `${fieldsPath}.assignee`, readUser),
    updatedAt: readString(fields.updated, `${fieldsPath}.updated`),
  };
  const project = parseProject(fields.project, `${fieldsPath}.project`, siteUrl);
  return { header, project, fields };
}

/** The item's key, and its site: the origin of its `webUrl`. */
export function parseLocation(node: unknown, path: string): WorkItemReference {
  const record = readRecord(node, path);
  return {
    siteUrl: readOrigin(record.webUrl, `${path}.webUrl`),
    key: readString(record.key, `${path}.key`),
  };
}

export function parseSummary(
  node: unknown,
  path: string,
): { item: WorkItemSummary; project: Project } {
  const { header, project, fields } = parseHeader(node, path);
  const parent = readOptional(fields.parent, `${path}.fields.parent`, (value, parentPath) =>
    parseReference(value, parentPath, header.siteUrl),
  );
  const links = parseLinks(fields.issuelinks, `${path}.fields.issuelinks`, header.siteUrl);
  return { item: { ...header, detail: 'summary', parent, links }, project };
}

export function parseLinks(value: unknown, path: string, siteUrl: string): WorkItemLink[] {
  return readList(value, path, (link, linkPath) => parseLink(link, linkPath, siteUrl));
}

function parseLink(value: unknown, path: string, siteUrl: string): WorkItemLink {
  const record = readRecord(value, path);
  const type = readRecord(record.type, `${path}.type`);
  const direction = record.outwardIssue === undefined ? 'inward' : 'outward';
  const side = `${direction}Issue`;
  const sidePath = `${path}.${side}`;
  const linkedFields = readRecord(readRecord(record[side], sidePath).fields, `${sidePath}.fields`);
  return {
    id: readString(record.id, `${path}.id`),
    type: readString(type.name, `${path}.type.name`),
    relation: readString(type[direction], `${path}.type.${direction}`),
    direction,
    item: parseReference(record[side], sidePath, siteUrl),
    status: readLinkedStatus(linkedFields.status, `${sidePath}.fields.status`),
  };
}

/** A work item another one names, such as its parent, which is on the same site. */
export function parseReference(value: unknown, path: string, siteUrl: string): WorkItemReference {
  return { siteUrl, key: readString(readRecord(value, path).key, `${path}.key`) };
}

function parseProject(value: unknown, path: string, siteUrl: string): Project {
  const record = readRecord(value, path);
  return {
    siteUrl,
    key: readString(record.key, `${path}.key`),
    id: readString(record.id, `${path}.id`),
    name: readString(record.name, `${path}.name`),
    typeKey: readString(record.projectTypeKey, `${path}.projectTypeKey`),
    isTeamManaged: record.simplified === true,
    category: readOptional(record.projectCategory, `${path}.projectCategory`, readNamed),
  };
}

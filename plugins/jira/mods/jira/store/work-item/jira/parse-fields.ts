import { isRecord } from '../is-record.js';
import type { Named } from '../model/named.js';
import type { Status } from '../model/status.js';
import type { User } from '../model/user.js';
import type { WorkItemType } from '../model/work-item-type.js';

/** A connector answer that does not have the shape this reader expects. */
export class ResponseShapeError extends Error {
  constructor(path: string, expected: string) {
    super(
      `The Atlassian connector answered in an unexpected shape: ${path} is not ${expected}. Update the jira plugin, or report this if it is current.`,
    );
  }
}

/** Rethrows anything but an answer of an unexpected shape. */
export function failedFrom(error: unknown): { kind: 'failed'; message: string } {
  if (error instanceof ResponseShapeError) return { kind: 'failed', message: error.message };
  throw error;
}

const STATUS_CATEGORIES: readonly Status['category'][] = ['new', 'indeterminate', 'done'];

/** Jira leaves an empty field out or sends it as `null`; both are absent. */
function isAbsent(value: unknown): value is null | undefined {
  return value === null || value === undefined;
}

export function readRecord(value: unknown, path: string): Record<string, unknown> {
  if (!isRecord(value)) throw new ResponseShapeError(path, 'an object');
  return value;
}

export function readString(value: unknown, path: string): string {
  if (typeof value !== 'string') throw new ResponseShapeError(path, 'a string');
  return value;
}

/** The origin of a `webUrl`, which is the site that answered. */
export function readOrigin(value: unknown, path: string): string {
  const url = readString(value, path);
  if (!URL.canParse(url)) throw new ResponseShapeError(path, 'a URL');
  return new URL(url).origin;
}

export function readNumber(value: unknown, path: string): number {
  if (typeof value !== 'number') throw new ResponseShapeError(path, 'a number');
  return value;
}

export function readBoolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') throw new ResponseShapeError(path, 'a boolean');
  return value;
}

export function readOptional<Value>(
  value: unknown,
  path: string,
  read: (value: unknown, path: string) => Value,
): Value | undefined {
  return isAbsent(value) ? undefined : read(value, path);
}

/** An absent list is an empty one. */
export function readList<Item>(
  value: unknown,
  path: string,
  readItem: (item: unknown, path: string) => Item,
): Item[] {
  if (isAbsent(value)) return [];
  if (!Array.isArray(value)) throw new ResponseShapeError(path, 'a list');
  return value.map((item, index) => readItem(item, `${path}[${index}]`));
}

export function readNamed(value: unknown, path: string): Named {
  const record = readRecord(value, path);
  return { id: readString(record.id, `${path}.id`), name: readString(record.name, `${path}.name`) };
}

export function readUser(value: unknown, path: string): User {
  const record = readRecord(value, path);
  return {
    accountId: readString(record.accountId, `${path}.accountId`),
    displayName: readString(record.displayName, `${path}.displayName`),
  };
}

export function readWorkItemType(value: unknown, path: string): WorkItemType {
  const record = readRecord(value, path);
  return {
    ...readNamed(record, path),
    hierarchyLevel: readNumber(record.hierarchyLevel, `${path}.hierarchyLevel`),
  };
}

export function readStatus(value: unknown, path: string): Status {
  const record = readRecord(value, path);
  return { id: readString(record.id, `${path}.id`), ...readLinkedStatus(record, path) };
}

export function readLinkedStatus(value: unknown, path: string): Omit<Status, 'id'> {
  const record = readRecord(value, path);
  const category = readRecord(record.statusCategory, `${path}.statusCategory`).key;
  return {
    name: readString(record.name, `${path}.name`),
    category: readStatusCategory(category, `${path}.statusCategory.key`),
  };
}

export function readStatusCategory(value: unknown, path: string): Status['category'] {
  const known = STATUS_CATEGORIES.find((candidate) => candidate === value);
  if (known === undefined) throw new ResponseShapeError(path, STATUS_CATEGORIES.join(', '));
  return known;
}

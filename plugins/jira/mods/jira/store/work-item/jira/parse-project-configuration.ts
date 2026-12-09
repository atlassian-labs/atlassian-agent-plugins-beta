import type { Named } from '../model/named.js';
import type { ProjectField, ProjectWorkType } from '../model/project-configuration.js';
import type { Status } from '../model/status.js';
import {
  readBoolean,
  readList,
  readNamed,
  readOptional,
  readRecord,
  readStatusCategory,
  readString,
} from './parse-fields.js';

type ListedWorkType = Omit<ProjectWorkType, 'statuses' | 'fields'>;

export function parseListedWorkType(value: unknown, path: string): ListedWorkType {
  const record = readRecord(value, path);
  return { ...readNamed(record, path), isSubtask: readBoolean(record.subtask, `${path}.subtask`) };
}

/** By work type id, from an answer that lists each status once and each work type's status ids. */
export function parseStatusesByWorkType(answer: Record<string, unknown>): Map<string, Status[]> {
  const statuses = readList(answer.statuses, 'statuses', parseStatus);
  const statusById = new Map(statuses.map((status) => [status.id, status]));
  const workTypes = readList(answer.workTypes, 'workTypes', (value, path) => {
    const record = readRecord(value, path);
    const statusIds = readList(record.statusIds, `${path}.statusIds`, readString);
    const ofWorkType = statusIds.flatMap((id) => statusById.get(id) ?? []);
    return [readString(record.id, `${path}.id`), ofWorkType] as const;
  });
  return new Map(workTypes);
}

export function parseProjectField(value: unknown, path: string): ProjectField {
  const record = readRecord(value, path);
  const schema = readRecord(record.schema, `${path}.schema`);
  return {
    id: readString(record.fieldId, `${path}.fieldId`),
    name: readString(record.name, `${path}.name`),
    isRequired: readBoolean(record.required, `${path}.required`),
    valueType: readString(schema.type, `${path}.schema.type`),
    allowedValues: readOptional(
      record.allowedValues,
      `${path}.allowedValues`,
      (values, valuesPath) => readList(values, valuesPath, parseAllowedValue),
    ),
  };
}

/** A select option carries its label as `value`, with no `name`. */
function parseAllowedValue(value: unknown, path: string): Named {
  const record = readRecord(value, path);
  return {
    id: readString(record.id, `${path}.id`),
    name: readString(record.name ?? record.value, `${path}.name`),
  };
}

function parseStatus(value: unknown, path: string): Status {
  const record = readRecord(value, path);
  return {
    ...readNamed(record, path),
    category: readStatusCategory(record.category, `${path}.category`),
  };
}

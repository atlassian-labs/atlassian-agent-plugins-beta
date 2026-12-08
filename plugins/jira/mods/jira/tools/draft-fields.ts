import type { FieldValues, ProjectField, ProjectWorkType } from '../store/index';
import { sameName } from './same-name';

/** Fields the tool's own inputs fill, or Jira fills itself. */
const FILLED_BY_TOOL = new Set([
  'project',
  'issuetype',
  'reporter',
  'summary',
  'description',
  'parent',
]);

export type FieldsCheck =
  /** The values keyed by each field's name as Jira spells it, a list where the field takes several. */
  { kind: 'checked'; fields: FieldValues } | { kind: 'rejected'; message: string };

/** Checks the given values against the work type's fields as the project's configuration lists them. Pure. */
export function checkDraftFields(workType: ProjectWorkType, given: FieldValues): FieldsCheck {
  const checked: Record<string, FieldValues[string]> = {};
  for (const [name, value] of Object.entries(given)) {
    const field = workType.fields.find(
      (candidate) => !FILLED_BY_TOOL.has(candidate.id) && sameName(candidate.name, name),
    );
    if (field === undefined) return unknownField(workType, name);
    const values = (typeof value === 'string' ? [value] : value).map((each) => each.trim());
    const rejection = rejectionOf(field, values);
    if (rejection !== undefined) return { kind: 'rejected', message: rejection };
    checked[field.name] = takesSeveral(field)
      ? values.map((each) => allowedSpelling(field, each))
      : allowedSpelling(field, values[0] ?? '');
  }
  const missing = workType.fields.filter(
    (field) => field.isRequired && !FILLED_BY_TOOL.has(field.id) && !(field.name in checked),
  );
  if (missing.length > 0) {
    return {
      kind: 'rejected',
      message: `A ${workType.name} needs ${missing.map(describeField).join('; ')}.`,
    };
  }
  return { kind: 'checked', fields: checked };
}

function unknownField(workType: ProjectWorkType, name: string): FieldsCheck {
  const names = workType.fields
    .filter((field) => !FILLED_BY_TOOL.has(field.id))
    .map((field) => field.name);
  return {
    kind: 'rejected',
    message: `"${name}" is not a field a ${workType.name} has. Its fields are: ${names.join(', ')}.`,
  };
}

function rejectionOf(field: ProjectField, values: readonly string[]): string | undefined {
  if (values.length === 0 || values.some((value) => value === '')) {
    return `${field.name} was given no value.`;
  }
  if (values.length > 1 && !takesSeveral(field)) return `${field.name} takes one value only.`;
  const allowed = field.allowedValues;
  if (allowed === undefined) return undefined;
  const outside = values.find((value) => !allowed.some((option) => sameName(option.name, value)));
  if (outside === undefined) return undefined;
  return `"${outside}" is not an allowed value of ${field.name}: ${allowed.map((option) => option.name).join(', ')}.`;
}

function takesSeveral(field: ProjectField): boolean {
  return field.valueType === 'array';
}

/** The value as Jira spells it, where the field lists its allowed values. */
function allowedSpelling(field: ProjectField, value: string): string {
  return field.allowedValues?.find((option) => sameName(option.name, value))?.name ?? value;
}

function describeField({ name, allowedValues }: ProjectField): string {
  if (allowedValues === undefined) return name;
  return `${name} (one of ${allowedValues.map((option) => option.name).join(', ')})`;
}

import { FIELD_FORMATS, TemplateInvalidError } from './types';
import type { FieldFormat, FieldLength, LengthUnit, TemplateField } from './types';

/** Where an error points: the file and the key path within it. */
export interface Site {
  file: string;
  at: string;
}

export type JsonMap = Record<string, unknown>;

export const NAME = /^[a-z][a-z0-9-]*$/;

export const FIELD_KEYS = ['name', 'format', 'heading', 'guidance', 'length', 'labels'] as const;
export const LENGTH_KEYS = ['unit', 'min', 'max', 'severity'] as const;

export const UNITS: Readonly<Record<FieldFormat, readonly LengthUnit[]>> = {
  prose: ['words', 'sentences'],
  bullets: ['items'],
  labelled: ['words', 'sentences'],
};

export function isMap(value: unknown): value is JsonMap {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function invalid({ file, at }: Site, message: string): TemplateInvalidError {
  return new TemplateInvalidError(file, at, message);
}

export function checkKeys(map: JsonMap, allowed: readonly string[], site: Site): void {
  const unknown = Object.keys(map).find((key) => !allowed.includes(key));
  if (unknown === undefined) return;
  const at = site.at === '' ? unknown : `${site.at}.${unknown}`;
  throw invalid(
    { file: site.file, at },
    `Unknown key \`${unknown}\`. Allowed: ${allowed.join(', ')}.`,
  );
}

export function nonEmptyString(value: unknown, site: Site, what: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw invalid(site, `${what} is a non-empty string.`);
  }
  return value;
}

/** One field, its `required` flag left false for the template to set. */
export function parseField(value: unknown, site: Site, seen: Set<string>): TemplateField {
  if (!isMap(value)) throw invalid(site, 'A field is a map.');
  const at = (key: string): Site => ({ file: site.file, at: `${site.at}.${key}` });
  if (value.required !== undefined) {
    throw invalid(at('required'), '`required` is a list on the template, not a field property.');
  }
  checkKeys(value, FIELD_KEYS, site);

  const { name } = value;
  if (typeof name !== 'string' || !NAME.test(name)) {
    throw invalid(at('name'), 'A field has a `name` matching [a-z][a-z0-9-]*.');
  }
  if (seen.has(name)) throw invalid(at('name'), `The field name \`${name}\` is already declared.`);
  seen.add(name);

  const format = FIELD_FORMATS.find((candidate) => candidate === value.format);
  if (format === undefined) {
    throw invalid(at('format'), `A field has a \`format\`: ${FIELD_FORMATS.join(', ')}.`);
  }
  if (value.guidance !== undefined && typeof value.guidance !== 'string') {
    throw invalid(at('guidance'), '`guidance` is a string.');
  }
  return {
    name,
    format,
    required: false,
    heading:
      value.heading === undefined
        ? name
        : nonEmptyString(value.heading, at('heading'), '`heading`'),
    guidance: value.guidance === undefined ? '' : oneLine(value.guidance),
    length: value.length === undefined ? null : parseLength(value.length, format, at('length')),
    labels: parseLabels(value.labels, format, at('labels')),
  };
}

/** Guidance on one line: each run of whitespace holding a line break becomes one space. */
function oneLine(text: string): string {
  return text.trim().replace(/\s*[\r\n]\s*/g, ' ');
}

function parseLabels(value: unknown, format: FieldFormat, site: Site): readonly string[] | null {
  if (format !== 'labelled') {
    if (value !== undefined) throw invalid(site, '`labels` belongs to a labelled field alone.');
    return null;
  }
  if (!Array.isArray(value) || value.length === 0) {
    throw invalid(site, 'A labelled field names its `labels`, a non-empty list.');
  }
  const labels = value.map((entry: unknown) => nonEmptyString(entry, site, 'A label'));
  if (new Set(labels).size !== labels.length) throw invalid(site, '`labels` repeats a label.');
  return labels;
}

function parseLength(value: unknown, format: FieldFormat, site: Site): FieldLength {
  if (!isMap(value)) throw invalid(site, '`length` is a map.');
  checkKeys(value, LENGTH_KEYS, site);
  const at = (key: string): Site => ({ file: site.file, at: `${site.at}.${key}` });
  const allowed = UNITS[format];
  const unit = allowed.find((candidate) => candidate === value.unit);
  if (unit === undefined) {
    throw invalid(
      at('unit'),
      `\`unit\` does not fit a ${format} field. Expected ${allowed.join(' or ')}.`,
    );
  }
  const severity = value.severity ?? 'warn';
  if (severity !== 'warn' && severity !== 'fail') {
    throw invalid(at('severity'), '`severity` is `warn` or `fail`.');
  }
  const min = bound(value.min, at('min'));
  const max = bound(value.max, at('max'));
  if (min === undefined && max === undefined) {
    throw invalid(site, '`length` needs a `min`, a `max`, or both.');
  }
  if (min !== undefined && max !== undefined && min > max) {
    throw invalid(at('min'), '`min` is over `max`.');
  }
  return {
    unit,
    ...(min === undefined ? {} : { min }),
    ...(max === undefined ? {} : { max }),
    severity,
  };
}

function bound(value: unknown, site: Site): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw invalid(site, 'A length bound is a whole number, zero or more.');
  }
  return value;
}

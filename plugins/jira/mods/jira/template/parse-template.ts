import { checkKeys, invalid, isMap, NAME, nonEmptyString, parseField } from './parse-field';
import type { JsonMap, Site } from './parse-field';
import { TEMPLATE_KINDS } from './types';
import type { Template, TemplateField, TemplateKind } from './types';

export const TOP_KEYS = [
  'schema',
  'kind',
  'description',
  'work-type',
  'required',
  'fields',
  'body',
] as const;
const PLACEHOLDER = /\{\{[^{}]*\}\}/g;
const PLACEHOLDER_NAME = /^\{\{([A-Za-z][A-Za-z0-9.-]*)\}\}$/;
export const FIELD_PREFIX = 'field.';
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

const ITEM = ['key', 'item.summary', 'item.url'] as const;
const PULL_REQUEST = ['pullRequest.url'] as const;
export type Fact = (typeof ITEM)[number] | (typeof PULL_REQUEST)[number];
export type LayoutKind = Exclude<TemplateKind, 'work-item'>;

/** The bare `{{<fact>}}` placeholders each kind's body may use. */
export const FACTS: Readonly<Record<LayoutKind, readonly Fact[]>> = {
  comment: [...ITEM, ...PULL_REQUEST],
  'pull-request': ITEM,
};

/** The kind a file declares; null where it declares none that can be read, which parsing the file then reports. */
export function declaredKind(text: string): TemplateKind | null {
  try {
    const map = parseJson(text, { file: '', at: 'document' });
    return TEMPLATE_KINDS.find((candidate) => candidate === map.kind) ?? null;
  } catch {
    return null;
  }
}

/** A template file's text as a template named `name`, or the error naming the file and the path into it. */
export function parseTemplate(text: string, file: string, name: string): Template {
  const map = parseJson(text, { file, at: 'document' });
  const at = (key: string): Site => ({ file, at: key });
  if (map.schema !== 1) throw invalid(at('schema'), '`schema` is the number 1.');
  const kind = TEMPLATE_KINDS.find((candidate) => candidate === map.kind);
  if (kind === undefined) {
    throw invalid(at('kind'), `\`kind\` is one of ${TEMPLATE_KINDS.join(', ')}.`);
  }
  const description = nonEmptyString(map.description, at('description'), '`description`');
  checkKeys(map, TOP_KEYS, at(''));
  const workType = parseWorkType(map['work-type'], kind, at('work-type'));
  if (!NAME.test(name)) {
    throw invalid(at('name'), `The name "${name}" does not match [a-z][a-z0-9-]*.`);
  }
  const fields = parseFields(map, kind, file);
  const body = parseBody(map.body, { kind, fields }, at('body'));
  return { kind, name, description, workType, fields, body };
}

function parseJson(text: string, site: Site): JsonMap {
  let value: unknown;
  try {
    value = JSON.parse(text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw invalid(site, `The file is not valid JSON: ${reason}`);
  }
  if (!isMap(value)) throw invalid(site, 'The document is not a map of keys.');
  return value;
}

function parseWorkType(value: unknown, kind: TemplateKind, site: Site): string | null {
  if (value === undefined) return null;
  if (kind !== 'work-item')
    throw invalid(site, '`work-type` belongs to a work-item template alone.');
  return nonEmptyString(value, site, '`work-type`, a Jira work type name,').trim();
}

function parseFields(map: JsonMap, kind: TemplateKind, file: string): readonly TemplateField[] {
  const site: Site = { file, at: 'fields' };
  if (map.fields === undefined && kind !== 'pull-request') {
    throw invalid(site, `A ${kind} template declares \`fields\`.`);
  }
  const listed = map.fields ?? [];
  if (!Array.isArray(listed)) throw invalid(site, '`fields` is a list.');
  const seen = new Set<string>();
  const declared = listed.map((entry: unknown, index) =>
    parseField(entry, { file, at: `fields[${index}]` }, seen),
  );
  const required = parseRequired(map.required, declared, file);
  return declared.map((field) => ({ ...field, required: required.has(field.name) }));
}

function parseRequired(
  value: unknown,
  fields: readonly TemplateField[],
  file: string,
): ReadonlySet<string> {
  if (value === undefined) return new Set();
  if (!Array.isArray(value)) {
    throw invalid({ file, at: 'required' }, '`required` is a list of field names.');
  }
  const names = new Set<string>();
  value.forEach((entry: unknown, index) => {
    const site = { file, at: `required[${index}]` };
    if (typeof entry !== 'string') throw invalid(site, 'A `required` entry is a field name.');
    if (!fields.some((field) => field.name === entry)) {
      throw invalid(site, `The field \`${entry}\` is not declared.`);
    }
    if (names.has(entry)) throw invalid(site, `The field \`${entry}\` is already listed.`);
    names.add(entry);
  });
  return names;
}

interface Layout {
  kind: TemplateKind;
  fields: readonly TemplateField[];
}

function parseBody(value: unknown, { kind, fields }: Layout, site: Site): string | null {
  if (kind === 'work-item') {
    if (value !== undefined) throw invalid(site, 'A work-item template takes no `body`.');
    return null;
  }
  if (value !== undefined && typeof value !== 'string') throw invalid(site, '`body` is a string.');
  const body = (value ?? '').trim();
  if (body === '') throw invalid(site, `A ${kind} template has a body: its layout.`);
  checkPlaceholders(body, { facts: FACTS[kind], fields }, site);
  return body;
}

interface Placeholders {
  facts: readonly Fact[];
  fields: readonly TemplateField[];
}

function checkPlaceholders(body: string, { facts, fields }: Placeholders, site: Site): void {
  for (const token of body.match(PLACEHOLDER) ?? []) {
    const key = PLACEHOLDER_NAME.exec(token)?.[1];
    if (key !== undefined && isKnown(key, facts, fields)) continue;
    const known = facts.map((fact) => `{{${fact}}}`).join(', ');
    throw invalid(site, `${token} is neither {{field.<declared name>}} nor one of ${known}.`);
  }
}

function isKnown(key: string, facts: readonly Fact[], fields: readonly TemplateField[]): boolean {
  if (!key.startsWith(FIELD_PREFIX)) return facts.some((fact) => fact === key);
  return fields.some((field) => field.name === key.slice(FIELD_PREFIX.length));
}

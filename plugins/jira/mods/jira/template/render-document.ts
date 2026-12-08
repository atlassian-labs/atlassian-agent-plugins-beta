import { labelledValue, textsOf } from './field-value';
import { FIELD_PREFIX } from './parse-template';
import type { Template, TemplateField, TemplateValues } from './types';

const PLACEHOLDER = /\{\{([A-Za-z][A-Za-z0-9.-]*)\}\}/g;
const HEADING = /^#{1,6}\s/;

/** What a body's bare placeholders render as, by name; one left out renders empty. */
export type Facts = Readonly<Record<string, string>>;

interface Line {
  text: string;
  isHeading: boolean;
  isBlank: boolean;
}

/** The template's body with its placeholders filled, less each line whose placeholders all rendered empty and each heading left with a blank section. Pure. */
export function renderDocument(template: Template, values: TemplateValues, facts: Facts): string {
  const lines = (template.body ?? '').split('\n').flatMap((line) => {
    const rendered = renderLine(line, (key) => {
      if (!key.startsWith(FIELD_PREFIX)) return (facts[key] ?? '').trim();
      const name = key.slice(FIELD_PREFIX.length);
      const field = template.fields.find((candidate) => candidate.name === name);
      return field === undefined ? '' : renderField(field, values);
    });
    return rendered === null ? [] : [rendered];
  });
  const text = withoutDoubledBlanks(withoutEmptySections(lines))
    .map((line) => line.text)
    .join('\n')
    .trimEnd();
  return text === '' ? '' : `${text}\n`;
}

/** Null where the line has placeholders and every one rendered empty. */
function renderLine(line: string, valueFor: (key: string) => string): Line | null {
  let placeholders = 0;
  let filled = 0;
  const text = line.replace(PLACEHOLDER, (_token, key: string) => {
    const value = valueFor(key);
    placeholders += 1;
    if (value !== '') filled += 1;
    return value;
  });
  if (placeholders > 0 && filled === 0) return null;
  return { text, isHeading: HEADING.test(line), isBlank: line.trim() === '' };
}

/** A field's value as markdown: prose as it is, bullets as `- ` lines, labelled as `<label>: <value>` lines in the template's order. */
function renderField(field: TemplateField, values: TemplateValues): string {
  const texts = textsOf(field, values[field.name]);
  if (field.format === 'bullets') return texts.map((text) => `- ${text}`).join('\n');
  if (field.format === 'prose') return texts.join('\n\n');
  const given = labelledValue(field, texts).values;
  return (field.labels ?? [])
    .filter((label) => given.has(label))
    .map((label) => `${label}: ${given.get(label)}`)
    .join('\n');
}

function withoutEmptySections(lines: readonly Line[]): readonly Line[] {
  const starts = lines.flatMap((line, index) => (line.isHeading && index > 0 ? [index] : []));
  const bounds = [0, ...starts, lines.length];
  return bounds.slice(0, -1).flatMap((start, index) => {
    const section = lines.slice(start, bounds[index + 1]);
    const isEmpty =
      section[0]?.isHeading === true && section.slice(1).every((line) => line.text.trim() === '');
    return isEmpty ? [] : section;
  });
}

function withoutDoubledBlanks(lines: readonly Line[]): readonly Line[] {
  return lines.filter((line, index) => !line.isBlank || (index > 0 && !lines[index - 1]?.isBlank));
}

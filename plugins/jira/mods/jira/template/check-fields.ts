import { labelledValue, textsOf } from './field-value';
import type { Template, TemplateField, TemplateValues } from './types';

/** What is wrong with one field's value. `fail` refuses the values; `warn` does not. */
export interface FieldFault {
  field: string;
  /** What is wrong, to read after the field's name. */
  message: string;
  severity: 'fail' | 'warn';
}

const SENTENCE_END = /[.!?]+['")\]]*(?:\s+|$)/;

/** Every fault in the values given for a template's fields: names it does not declare first, then each field in the template's order. Pure. */
export function checkFields(template: Template, values: TemplateValues): readonly FieldFault[] {
  const names = template.fields.map((field) => field.name);
  const undeclared = Object.keys(values)
    .filter((name) => !names.includes(name))
    .map((name) =>
      fail(name, `is not a field of this template. Its fields are: ${names.join(', ')}`),
    );
  return [...undeclared, ...template.fields.flatMap((field) => checkField(field, values))];
}

function checkField(field: TemplateField, values: TemplateValues): readonly FieldFault[] {
  const value = values[field.name];
  const texts = textsOf(field, value);
  if (texts.length === 0)
    return field.required ? [fail(field.name, 'is required and has no value')] : [];
  if (field.format === 'labelled') return checkLabelled(field, texts);
  if (field.format === 'bullets') return lengthFault(field, texts.length);
  if (typeof value !== 'string') return [fail(field.name, 'takes one text, not a list')];
  return lengthFault(field, countOf(field, texts[0] ?? ''));
}

function checkLabelled(field: TemplateField, texts: readonly string[]): readonly FieldFault[] {
  const labels = field.labels ?? [];
  const { values, stray } = labelledValue(field, texts);
  const form = `"<label>: <value>" for one of ${labels.join(', ')}`;
  return [
    ...stray.map((text) => fail(field.name, `has the line "${text}", which is not ${form}`)),
    ...labels
      .filter((label) => !values.has(label))
      .map((label) => fail(field.name, `has no value for ${label}`)),
    ...[...values].flatMap(([label, text]) => lengthFault(field, countOf(field, text), label)),
  ];
}

function lengthFault(field: TemplateField, count: number, label?: string): readonly FieldFault[] {
  if (field.length === null) return [];
  const { unit, min, max, severity } = field.length;
  const isUnder = min !== undefined && count < min;
  const isOver = max !== undefined && count > max;
  if (!isUnder && !isOver) return [];
  const bound = isUnder ? `at least ${min}` : `at most ${max}`;
  const subject = label === undefined ? '' : `${label} `;
  return [
    { field: field.name, message: `${subject}has ${count} ${unit}; ${bound} expected`, severity },
  ];
}

function countOf(field: TemplateField, text: string): number {
  return field.length?.unit === 'sentences' ? countSentences(text) : countWords(text);
}

function countWords(text: string): number {
  return text.trim() === '' ? 0 : text.trim().split(/\s+/).length;
}

/** A heuristic: a sentence ends at terminal punctuation followed by whitespace or the end of the text. */
function countSentences(text: string): number {
  const sentences = text.split(SENTENCE_END).filter((part) => part.trim() !== '');
  return Math.max(sentences.length, 1);
}

function fail(field: string, message: string): FieldFault {
  return { field, message, severity: 'fail' };
}

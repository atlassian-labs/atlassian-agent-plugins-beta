import type { TemplateField, TemplateValue } from './types';

/** A labelled field's value, line by line: the lines that name a label and those that do not. */
export interface LabelledValue {
  /** Each label given, as the template spells it, to its value. */
  values: ReadonlyMap<string, string>;
  /** Each line that is not `<label>: <value>` for one of the field's labels. */
  stray: readonly string[];
}

/** The value's texts, trimmed, without the blank ones: a text's lines for a labelled field, else the text whole. */
export function textsOf(field: TemplateField, value: TemplateValue | undefined): readonly string[] {
  if (value === undefined) return [];
  const texts = typeof value === 'string' ? splitText(field, value) : value;
  return texts.map((text) => text.trim()).filter((text) => text !== '');
}

function splitText(field: TemplateField, text: string): readonly string[] {
  return field.format === 'labelled' ? text.split('\n') : [text];
}

export function labelledValue(field: TemplateField, texts: readonly string[]): LabelledValue {
  const labels = field.labels ?? [];
  const values = new Map<string, string>();
  const stray: string[] = [];
  for (const text of texts) {
    const label = labels.find((candidate) => isLabelOf(text, candidate));
    const value = label === undefined ? '' : text.slice(text.indexOf(':') + 1).trim();
    if (label === undefined || value === '') stray.push(text);
    else values.set(label, value);
  }
  return { values, stray };
}

function isLabelOf(text: string, label: string): boolean {
  const colon = text.indexOf(':');
  return colon !== -1 && text.slice(0, colon).trim().toLowerCase() === label.toLowerCase();
}

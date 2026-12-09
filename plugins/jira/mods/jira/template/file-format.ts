import { FIELD_KEYS, LENGTH_KEYS, NAME, UNITS } from './parse-field';
import { FACTS, FIELD_PREFIX, TOP_KEYS } from './parse-template';
import type { Fact, LayoutKind } from './parse-template';
import { FIELD_FORMATS } from './types';
import type { TemplateKind } from './types';

type TopKey = (typeof TOP_KEYS)[number];
type FieldKey = (typeof FIELD_KEYS)[number];
type LengthKey = (typeof LENGTH_KEYS)[number];

const FACT_MEANINGS: Readonly<Record<Fact, string>> = {
  key: "the item's key",
  'item.summary': "the item's summary",
  'item.url': "the item's URL",
  'pullRequest.url': "the pull request's URL, empty where there is none",
};

/** The template file format the parser enforces for `kind`, as sentences for the agent editing a file. */
export function fileFormat(kind: TemplateKind): string {
  const topKeys = TOP_KEYS.flatMap((key) => {
    const text = topKeyText(key, kind);
    return text === null ? [] : [text];
  });
  const sentences = [
    `The file is one JSON object. Its keys: ${topKeys.join('; ')}.`,
    `A field object's keys: ${FIELD_KEYS.map(fieldKeyText).join('; ')}.`,
    `A \`length\` object's keys: ${LENGTH_KEYS.map(lengthKeyText).join('; ')}. It gives \`min\`, \`max\` or both, \`min\` not over \`max\`.`,
    'Any other key, at the top level, in a field or in `length`, is refused.',
  ];
  if (kind === 'work-item') return sentences.join(' ');
  return [...sentences, ...bodyFormat(kind)].join(' ');
}

function topKeyText(key: TopKey, kind: TemplateKind): string | null {
  switch (key) {
    case 'schema':
      return '`schema`, the number 1';
    case 'kind':
      return `\`kind\`, "${kind}"`;
    case 'description':
      return '`description`, one line saying when to pick this template';
    case 'work-type':
      return kind === 'work-item' ? '`work-type`, optional, one Jira work type name' : null;
    case 'required':
      return '`required`, optional, a list naming once each field that needs a value';
    case 'fields':
      return kind === 'pull-request'
        ? '`fields`, optional, the ordered list of field objects'
        : '`fields`, the ordered list of field objects';
    case 'body':
      return kind === 'work-item'
        ? null
        : '`body`, the layout, a string with each line break written as \\n';
  }
}

function fieldKeyText(key: FieldKey): string {
  switch (key) {
    case 'name':
      return `\`name\`, matching ${NAME.source.slice(1, -1)} and unique in the template`;
    case 'format':
      return `\`format\`, one of ${FIELD_FORMATS.join(', ')}`;
    case 'heading':
      return "`heading`, optional, the field's heading, its name where left out";
    case 'guidance':
      return '`guidance`, optional, what the field holds';
    case 'length':
      return '`length`, optional, the range a value stays inside';
    case 'labels':
      return '`labels`, for a labelled field alone and required there, a non-empty list of unique labels each value carries';
  }
}

function lengthKeyText(key: LengthKey): string {
  switch (key) {
    case 'unit': {
      const units = FIELD_FORMATS.map((format) => `${UNITS[format].join(' or ')} for ${format}`);
      return `\`unit\`, ${units.join(', ')}`;
    }
    case 'min':
      return '`min`, the least, a whole number';
    case 'max':
      return '`max`, the most, a whole number';
    case 'severity':
      return '`severity`, warn, the default, or fail, which refuses a value outside the range';
  }
}

function bodyFormat(kind: LayoutKind): readonly string[] {
  const facts = FACTS[kind].map((fact) => `{{${fact}}}, ${FACT_MEANINGS[fact]}`);
  return [
    'In `body`, a value renders trimmed: prose as written, bullets as "- " lines, labelled as "<label>: <value>" lines in the declared order.',
    `Its placeholders: {{${FIELD_PREFIX}<name>}} for a declared field; ${facts.join('; ')}. Any other placeholder is refused.`,
    'A line whose placeholders all render empty is dropped, and so is a heading whose section, to the next heading or the end, renders blank.',
  ];
}

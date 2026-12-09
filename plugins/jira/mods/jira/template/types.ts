export const TEMPLATE_KINDS = ['work-item', 'comment', 'pull-request'] as const;
export type TemplateKind = (typeof TEMPLATE_KINDS)[number];

export const FIELD_FORMATS = ['prose', 'bullets', 'labelled'] as const;
export type FieldFormat = (typeof FIELD_FORMATS)[number];

export type LengthUnit = 'words' | 'sentences' | 'items';

export interface FieldLength {
  unit: LengthUnit;
  min?: number;
  max?: number;
  severity: 'warn' | 'fail';
}

export interface TemplateField {
  name: string;
  format: FieldFormat;
  required: boolean;
  /** The field's name where the file gives no heading. */
  heading: string;
  /** Empty where the file gives none. */
  guidance: string;
  length: FieldLength | null;
  /** The keys a labelled field's object names; null for every other format. */
  labels: readonly string[] | null;
}

export interface Template {
  kind: TemplateKind;
  name: string;
  description: string;
  /** Null where the file declares none, and for every kind but a work item. */
  workType: string | null;
  fields: readonly TemplateField[];
  /** Null for a work item. */
  body: string | null;
}

/** One field's value as a call gives it: one text, or a list of texts. */
export type TemplateValue = string | readonly string[];

/** The values a call gives for a template's fields, by field name. */
export type TemplateValues = Readonly<Record<string, TemplateValue>>;

export type TemplateSource = 'repo' | 'built-in';

export interface ResolvedTemplate {
  template: Template;
  source: TemplateSource;
  /** The file's text as written, for a copy of it. */
  text: string;
  file: string;
}

/** A template file that is not one: named by its file and the path into it. */
export class TemplateInvalidError extends Error {
  constructor(
    readonly file: string,
    readonly documentPath: string,
    message: string,
  ) {
    super(message);
    this.name = 'TemplateInvalidError';
  }

  get detail(): string {
    return `${this.file}: ${this.documentPath}: ${this.message}`;
  }
}

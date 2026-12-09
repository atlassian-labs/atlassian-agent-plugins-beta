import { checkFields } from '../template/index';
import type { FieldFault, ResolvedTemplate } from '../template/index';
import type { FieldValues } from '../store/index';
import { refused, type Refused } from './outcome';

/** The values' faults that only warn, or the refusal naming every fault where one fails. */
export function checkDraftValues(
  { template }: ResolvedTemplate,
  values: FieldValues,
  /** The tool's call without its `choice`, every input named. */
  call: string,
): { kind: 'checked'; warnings: readonly FieldFault[] } | Refused {
  const faults = checkFields(template, values);
  if (faults.every(({ severity }) => severity === 'warn')) {
    return { kind: 'checked', warnings: faults };
  }
  return refused(
    'invalid',
    `The fields do not fit the ${template.kind} template "${template.name}": ${faults.map(faultText).join('; ')}.`,
    `Correct each field named in \`fields\`, then ${call}. show_template gives each field's format and length.`,
  );
}

export function faultText({ field, message }: FieldFault): string {
  return `${field} ${message}`;
}

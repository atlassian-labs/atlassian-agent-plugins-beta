import { messageOf } from '../message';
import { TEMPLATE_KINDS, TemplateInvalidError } from '../template/index';
import type { TemplateKind } from '../template/index';
import { refused, type Outcome, type Refused, type Unavailable } from './outcome';

export const KIND_NAMES = TEMPLATE_KINDS.join(', ');

export function templateKind(text: string): TemplateKind | undefined {
  return TEMPLATE_KINDS.find((kind) => kind === text.trim());
}

/** The refusal of a `kind` input that is not one of the three. */
export function unknownKind(given: string, next: string): Outcome {
  return refused('invalid', `"kind" was "${given}", not one of: ${KIND_NAMES}.`, next);
}

/** What a failed read of the templates answers; `retry` is the call to make once they read. */
export function failureOf(error: unknown, retry: string): Refused | Unavailable {
  if (error instanceof TemplateInvalidError) {
    return refused(
      'invalid',
      `A template file is broken. ${error.detail}`,
      `Fix that file at that path, or delete it, then ${retry}. Tell the user which file it is.`,
    );
  }
  return {
    kind: 'unavailable',
    cause: 'dependency',
    message: `The templates could not be read: ${messageOf(error)}`,
    steps: [],
    next: `Check the repository's .jira/templates folder and the plugin's install are readable, then ${retry}.`,
  };
}

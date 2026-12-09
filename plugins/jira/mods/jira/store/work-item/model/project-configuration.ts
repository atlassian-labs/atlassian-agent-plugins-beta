import type { Named } from './named.js';
import type { Status } from './status.js';

export interface ProjectConfiguration {
  workTypes: readonly ProjectWorkType[];
  /** When this was read from Jira, by the user's clock. */
  fetchedAt: string;
}

export interface ProjectWorkType extends Named {
  isSubtask: boolean;
  statuses: readonly Status[];
  fields: readonly ProjectField[];
}

export interface ProjectField extends Named {
  isRequired: boolean;
  /** Jira's schema type, such as "string", "number", "user" or "array". */
  valueType: string;
  /** Present where the value must be one of a fixed list. */
  allowedValues?: readonly Named[];
}

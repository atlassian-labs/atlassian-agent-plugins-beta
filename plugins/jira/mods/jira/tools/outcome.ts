import { firstLine, messageOf } from '../message';
import type { Step } from '../publish/index';
import type { Write } from '../store/index';

export type { Step };

/** What a tool's handler answers. `renderOutcome` turns it into the text the model reads. */
export type Outcome = Done | Decide | Refused | Unavailable;

export interface Done {
  kind: 'done';
  /** One line: what happened, "already done" included. */
  summary: string;
  facts: Readonly<Record<string, string>>;
  /** Text the caller passes on as it is, such as a description to raise a pull request with. */
  shown?: string;
  /** What a tool that lists work items, templates, template fields or work types lists, in its order; none for any other tool. */
  items: readonly ListedItem[];
  /** The writes of a tool that makes several, in order; none for a tool that makes one or none. */
  steps: readonly Step[];
  /** What the agent must tell the user. */
  caveats: readonly Note[];
  /** What the caller does next, where that is not obvious. */
  next?: string;
}

export type Decide = SiteDecision | OptionsDecision;

/** A choice only the user can make, already put to them in the Jira pane. */
export interface SiteDecision {
  kind: 'decide';
  code: 'site';
  /** What the user is asked. */
  question: string;
  /** What the caller does while the user chooses. */
  next: string;
}

/** A choice answered by calling the tool again with one option's `choice`. */
export interface OptionsDecision {
  kind: 'decide';
  code: 'blocked' | 'take-over' | 'transition' | 'setup' | 'link-type';
  /** True where only the user may answer, never the agent from what it knows. */
  askUser: boolean;
  question: string;
  /** What the user should see beside the question, such as what was found. */
  facts: Readonly<Record<string, string>>;
  /** Text to show the user as it is, such as a proposed file; null where there is none. */
  shown: string | null;
  options: readonly Option[];
  /** What the caller does with the answer. */
  next: string;
}

/** The call as given cannot work: the caller changes the input or tells the user. */
export interface Refused {
  kind: 'refused';
  reason: 'not-found' | 'forbidden' | 'invalid' | 'conflict';
  /** What failed. */
  message: string;
  /** What landed before it failed. */
  steps: readonly Step[];
  /** What the caller can do. */
  next: string;
}

/** Something the tool depends on could not be reached. */
export interface Unavailable {
  kind: 'unavailable';
  cause: 'connector' | 'dependency';
  /** What failed. */
  message: string;
  /** What landed before it failed. */
  steps: readonly Step[];
  /** What the caller can do. */
  next: string;
}

/** One work item, template, template field or work type of a list. */
export interface ListedItem {
  key: string;
  summary: string;
  /** Values the agent may quote or pass on, such as `status`. */
  facts: Readonly<Record<string, string>>;
}

interface Note {
  code: string;
  message: string;
}

export interface Option {
  label: string;
  detail: string;
  /** An opaque token: the action chosen and the state it was offered against. */
  choice: string;
}

/** A refusal that landed nothing before it. */
export function refused(reason: Refused['reason'], message: string, next: string): Refused {
  return { kind: 'refused', reason, message, steps: [], next };
}

/** The work item store failed to read; `subject` names what it was read for, and `retry` the call to make once it reads. */
export function storeUnreadable(subject: string, error: unknown, retry: string): Unavailable {
  return {
    kind: 'unavailable',
    cause: 'dependency',
    message: `The Jira work item store could not be read for ${subject}. It reported: ${firstLine(messageOf(error))}`,
    steps: [],
    next: `Put right what it reports, then ${retry}.`,
  };
}

interface FailedConnectorRead {
  /** Completes "<what>, so <consequence>." */
  what: string;
  consequence: string;
  reason: string;
  /** The call to make once the connector answers, every input named. */
  retry: string;
}

/** A read through the Atlassian connector failed. */
export function connectorUnread({
  what,
  consequence,
  reason,
  retry,
}: FailedConnectorRead): Unavailable {
  return {
    kind: 'unavailable',
    cause: 'connector',
    message: `${what}, so ${consequence}. The read failed with: ${firstLine(reason)}`,
    steps: [],
    next: `Check the Atlassian connector is connected with /mcp, then ${retry}.`,
  };
}

/** What the outcome says of a failed write, by how it failed: what did not happen, and what the agent does next. */
export interface WriteFailureAnswer {
  what: string;
  next: string;
}

/** A failed write as `refused` `forbidden` where Jira would not make the change, else `unavailable` `connector`. */
export function writeFailure(
  write: Exclude<Write, { kind: 'written' }>,
  answers: { refused: WriteFailureAnswer; failed: WriteFailureAnswer },
  steps: readonly Step[],
): Refused | Unavailable {
  const reason = firstLine(write.message);
  if (write.kind === 'refused') {
    const { what, next } = answers.refused;
    return {
      kind: 'refused',
      reason: 'forbidden',
      message: `${what}: Jira would not make the change. It answered: ${reason}`,
      steps,
      next,
    };
  }
  const { what, next } = answers.failed;
  return {
    kind: 'unavailable',
    cause: 'connector',
    message: `${what}. The write failed with: ${reason}`,
    steps,
    next,
  };
}

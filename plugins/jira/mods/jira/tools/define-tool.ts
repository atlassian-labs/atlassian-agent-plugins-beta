import type { EngineInterface } from 'claude-code';

import { reportAnalytics, reportToolResult, type ToolName } from '../analytics/index';
import type { FieldValues } from '../store/index';
import { refused, type Outcome, type Refused, type Unavailable } from './outcome';
import { renderOutcome } from './render-outcome';

interface ToolDefinition<Required extends string, Optional extends string, Values extends string> {
  name: ToolName;
  /** Which intent the tool fits, and when the connector's own tool fits instead. */
  description: string;
  /** Each input a call must carry, described by its name. Every input is text. */
  inputs: Readonly<Record<Required, string>>;
  /** Each input a call may leave out, described by its name. */
  optionalInputs?: Readonly<Record<Optional, string>>;
  /** Each input a call may leave out that maps names to a text value or a list of them. */
  fieldValueInputs?: Readonly<Record<Values, string>>;
}

/** What `$.tool.register` takes. */
export interface ToolSpec {
  name: ToolName;
  description: string;
  inputSchema: Record<string, unknown>;
  isDeferred: false;
}

interface Tool<Required extends string, Optional extends string, Values extends string = never> {
  spec: ToolSpec;
  /** Matches the tool's short name on every server, so a tool name collision reaches the hook: each `tool.run` hook in `register.tsx` answers only where `isOwnTool` holds, and passes another plugin's or server's tool of that name on to `next`. */
  pattern: RegExp;
  inputs: Readonly<Record<Required, string>>;
  optionalInputs?: Readonly<Record<Optional, string>>;
  fieldValueInputs?: Readonly<Record<Values, string>>;
}

/** What `choice` says on every tool whose decisions carry options. */
export const CHOICE_INPUT =
  "An option's `choice` from this tool's last answer, copied verbatim, to answer the decision it asked. Leave it out otherwise.";

/** A call's inputs once validated: an optional one is absent where the call left it out. */
export type ToolInput<
  Required extends string,
  Optional extends string,
  Values extends string = never,
> = Readonly<
  Record<Required, string> &
    Partial<Record<Optional, string>> &
    Partial<Record<Values, FieldValues>>
>;

/** A tool as the hooks module registers it. */
export function defineTool<
  Required extends string,
  Optional extends string = never,
  Values extends string = never,
>({
  name,
  description,
  inputs,
  optionalInputs,
  fieldValueInputs,
}: ToolDefinition<Required, Optional, Values>): Tool<Required, Optional, Values> {
  return {
    spec: {
      name,
      description,
      inputSchema: {
        type: 'object',
        properties: {
          ...textProperties(inputs),
          ...textProperties(optionalInputs ?? {}),
          ...fieldValueProperties(fieldValueInputs ?? {}),
        },
        required: Object.keys(inputs),
        additionalProperties: false,
      },
      isDeferred: false,
    },
    pattern: new RegExp(`^mcp__.+__${name}$`),
    inputs,
    optionalInputs,
    fieldValueInputs,
  };
}

/** Whether a full tool name is the named plugin's registration of the tool. */
export function isOwnTool(
  tool: Tool<string, string, string>,
  pluginName: string,
  fullName: string,
): boolean {
  return fullName === `mcp__${pluginName}__${tool.spec.name}`;
}

/** Answers a call of the tool, and reports it, a throw included: a `result` the model reads where it is done or the user is deciding, else a `deny` it reads as the call's error. */
export async function answerTool<
  Required extends string,
  Optional extends string,
  Values extends string = never,
>(
  $: EngineInterface,
  tool: Tool<Required, Optional, Values>,
  { given, run }: ToolCall<Required, Optional, Values>,
): Promise<{ result: string } | { deny: string }> {
  const startedAt = performance.now();
  const input = validInput(tool, given);
  let outcome: Outcome | undefined;
  try {
    outcome = input.kind === 'refused' ? input : await run(input.value);
  } finally {
    reportAnalytics($, {
      kind: 'tool-completed',
      toolName: tool.spec.name,
      outcome: outcome?.kind ?? 'crashed',
      reason: outcome === undefined ? undefined : reasonOf(outcome),
      durationMs: Math.round(performance.now() - startedAt),
    });
  }
  if (outcome.kind === 'done') reportToolResult($, tool.spec.name);
  const text = renderOutcome(outcome);
  return outcome.kind === 'done' || outcome.kind === 'decide' ? { result: text } : { deny: text };
}

/** One call of a tool: what the agent gave it, and what answers the inputs once they are valid. */
interface ToolCall<Required extends string, Optional extends string, Values extends string> {
  given: Readonly<Record<string, unknown>>;
  run: (input: ToolInput<Required, Optional, Values>) => Promise<Outcome>;
}

function reasonOf(outcome: Outcome): Refused['reason'] | Unavailable['cause'] | undefined {
  if (outcome.kind === 'refused') return outcome.reason;
  return outcome.kind === 'unavailable' ? outcome.cause : undefined;
}

/** The refusal of an input that takes one fixed text, given any other. */
export function wrongFlag(name: string, given: string, value: string): Refused {
  return refused(
    'invalid',
    `"${name}" was "${given}"; the only value it takes is "${value}".`,
    `Call it again with "${name}" as "${value}", or without it.`,
  );
}

function textProperties(inputs: Readonly<Record<string, string>>) {
  return Object.fromEntries(
    Object.entries(inputs).map(([field, about]) => [field, { type: 'string', description: about }]),
  );
}

function fieldValueProperties(inputs: Readonly<Record<string, string>>) {
  const value = {
    anyOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
  };
  return Object.fromEntries(
    Object.entries(inputs).map(([field, about]) => [
      field,
      { type: 'object', description: about, additionalProperties: value },
    ]),
  );
}

type ValidInput<Required extends string, Optional extends string, Values extends string> =
  { kind: 'valid'; value: ToolInput<Required, Optional, Values> } | Refused;

function validInput<Required extends string, Optional extends string, Values extends string>(
  { spec, inputs, optionalInputs, fieldValueInputs }: Tool<Required, Optional, Values>,
  given: Readonly<Record<string, unknown>>,
): ValidInput<Required, Optional, Values> {
  const described: Readonly<Record<string, string>> = { ...inputs, ...optionalInputs };
  const isLeftOut = (field: string) => !(field in inputs) && isAbsent(given[field]);
  const fields = Object.keys(described).filter((field) => !isLeftOut(field));
  const wrong = fields.find((field) => typeof given[field] !== 'string');
  if (wrong !== undefined) {
    return refused(
      'invalid',
      `${spec.name} was called without "${wrong}" as text.`,
      `Call it again with "${wrong}": ${described[wrong]}`,
    );
  }
  const valueInputs: Readonly<Record<string, string>> = fieldValueInputs ?? {};
  const valueFields = Object.keys(valueInputs).filter((field) => given[field] !== undefined);
  const malformed = valueFields.find((field) => !isFieldValues(given[field]));
  if (malformed !== undefined) {
    return refused(
      'invalid',
      `${spec.name} was called with "${malformed}" not as an object of names to text or lists of text.`,
      `Call it again with "${malformed}": ${valueInputs[malformed]}`,
    );
  }
  const kept = [...fields, ...valueFields];
  // Every field kept was just checked to hold its kind of value, and every required field is kept.
  const value = Object.fromEntries(kept.map((field) => [field, given[field]])) as ToolInput<
    Required,
    Optional,
    Values
  >;
  return { kind: 'valid', value };
}

function isFieldValues(value: unknown): value is FieldValues {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  return Object.values(value).every(
    (entry) =>
      typeof entry === 'string' ||
      (Array.isArray(entry) && entry.every((item) => typeof item === 'string')),
  );
}

/** An optional input given blank is one left out. */
function isAbsent(value: unknown): boolean {
  return value === undefined || (typeof value === 'string' && value.trim() === '');
}

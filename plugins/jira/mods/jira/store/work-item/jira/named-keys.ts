import { isRecord } from '../is-record.js';
import { PROJECT_KEY, WORK_ITEM_KEY } from '../work-item-key.js';

/** Any tool of an MCP server: a call on a work item or a project may come through whichever the connector gives. */
export const MCP_TOOL = /^mcp__.+__.+$/;

const ITEM_INPUTS = ['issueIdOrKey', 'inwardIssue', 'outwardIssue'];
const PROJECT_INPUTS = ['projectKey', 'projectIdOrKey'];

interface NamedKeys {
  itemKeys: readonly string[];
  projectKeys: readonly string[];
}

/** The work item and project keys a connector call names, in its own inputs and in those of the operation it runs under `inputs`. An id is no key. */
export function namedKeysOf(args: Readonly<Record<string, unknown>>): NamedKeys {
  const given = isRecord(args.inputs) ? [args, args.inputs] : [args];
  const valuesOf = (names: readonly string[]): string[] =>
    given
      .flatMap((inputs) => names.map((name) => inputs[name]))
      .filter((value) => typeof value === 'string')
      .map((value) => value.toUpperCase());
  return {
    itemKeys: valuesOf(ITEM_INPUTS).filter((key) => WORK_ITEM_KEY.test(key)),
    projectKeys: valuesOf(PROJECT_INPUTS).filter((key) => PROJECT_KEY.test(key)),
  };
}

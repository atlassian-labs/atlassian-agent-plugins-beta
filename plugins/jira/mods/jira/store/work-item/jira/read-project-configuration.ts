import type { Connector } from './connector.js';
import type { ProjectConfigurationRead } from './jira-reader.js';
import { failedFrom, readList, readNumber, readRecord } from './parse-fields.js';
import {
  parseListedWorkType,
  parseProjectField,
  parseStatusesByWorkType,
} from './parse-project-configuration.js';

interface ProjectOnSite {
  readonly siteUrl: string;
  readonly projectKey: string;
}

interface PagedList<Item> {
  readonly operation: string;
  readonly inputs: Record<string, unknown>;
  /** The property of the answer that holds the page's items. */
  readonly itemsProperty: string;
  readonly parseItem: (value: unknown, path: string) => Item;
}

/** The most either paged operation answers in one page. */
const PAGE_SIZE = 200;

/** Jira's answers for a project that is not there, or not visible to the account. */
const MISSING_STATUS_CODES: ReadonlySet<number> = new Set([403, 404]);

class OperationFailedError extends Error {
  constructor(
    message: string,
    readonly statusCode: number | undefined,
  ) {
    super(message);
  }
}

/** One call for the work types, one for the statuses, and one per work type for its fields. */
export async function readProjectConfiguration(
  connector: Connector,
  project: ProjectOnSite,
): Promise<ProjectConfigurationRead> {
  try {
    const [listedWorkTypes, statusesByWorkType] = await Promise.all([
      readEveryPage(connector, project, {
        operation: 'listJiraProjectIssueTypesMetadata',
        inputs: { projectIdOrKey: project.projectKey },
        itemsProperty: 'issueTypes',
        parseItem: parseListedWorkType,
      }),
      readStatusesByWorkType(connector, project),
    ]);
    const workTypes = await Promise.all(
      listedWorkTypes.map(async (workType) => ({
        ...workType,
        statuses: statusesByWorkType.get(workType.id) ?? [],
        fields: await readEveryPage(connector, project, {
          operation: 'getJiraIssueTypeMetaWithFields',
          inputs: {
            projectIdOrKey: project.projectKey,
            issueTypeId: workType.id,
            requiredFieldsOnly: false,
          },
          itemsProperty: 'fields',
          parseItem: parseProjectField,
        }),
      })),
    );
    return { kind: 'configuration', workTypes };
  } catch (error) {
    if (!(error instanceof OperationFailedError)) return failedFrom(error);
    const message = `Could not read ${project.projectKey}'s configuration: ${error.message}`;
    const isMissing = error.statusCode !== undefined && MISSING_STATUS_CODES.has(error.statusCode);
    return { kind: isMissing ? 'missing' : 'failed', message };
  }
}

async function readStatusesByWorkType(connector: Connector, project: ProjectOnSite) {
  const answer = await readOperation(connector, project.siteUrl, {
    name: 'listJiraStatuses',
    inputs: { mode: 'project', projectKey: project.projectKey },
  });
  return parseStatusesByWorkType(answer);
}

async function readEveryPage<Item>(
  connector: Connector,
  project: ProjectOnSite,
  list: PagedList<Item>,
): Promise<Item[]> {
  const items: Item[] = [];
  let total = 0;
  do {
    const answer = await readOperation(connector, project.siteUrl, {
      name: list.operation,
      inputs: { ...list.inputs, startAt: items.length, maxResults: PAGE_SIZE },
    });
    const page = readList(answer[list.itemsProperty], list.itemsProperty, list.parseItem);
    if (page.length === 0) return items;
    items.push(...page);
    total = readNumber(answer.total, 'total');
  } while (items.length < total);
  return items;
}

/** The operation's answer, out of its `data` envelope. */
async function readOperation(
  connector: Connector,
  siteUrl: string,
  operation: { name: string; inputs: Record<string, unknown> },
): Promise<Record<string, unknown>> {
  const answer = await connector.call('executeRead', { ...operation, cloudId: siteUrl });
  if (answer.kind !== 'answer') {
    const statusCode = answer.kind === 'error' ? answer.statusCode : undefined;
    throw new OperationFailedError(`${operation.name} failed: ${answer.message}`, statusCode);
  }
  return readRecord(readRecord(answer.value, 'answer').data, 'data');
}

import type { EngineInterface } from 'claude-code';

import { showDraft } from '../pane/index';
import {
  PROJECT_KEY,
  WORK_ITEM_KEY,
  type ProjectConfiguration,
  type ProjectWorkType,
  sessionWorkItemStore,
  type WorkItemStore,
} from '../store/index';
import type { HeldDraft } from '../types';
import { answerTool, CHOICE_INPUT, defineTool, type ToolInput } from './define-tool';
import { settleBlocking } from './draft-blocking';
import { checkDraftFields } from './draft-fields';
import { sameName } from './same-name';
import { connectorUnread, refused, storeUnreadable, type Outcome, type Refused } from './outcome';
import { callWith, callWithoutChoice } from './named-call';
import { SITE_INPUT, siteOfProject } from './project-site';
import { decideSite } from './site-decision';

export const CREATE_WORK_ITEM = defineTool({
  name: 'create_work_item',
  description:
    "Creates one Jira work item from a finished draft. Call it when the user asks to create, file, raise or log a work item, ticket, task, or issue, once its title and description are written and its work type chosen from show_project. To create an item with fields beyond those, use the Atlassian connector's own tools.",
  inputs: {
    project: "The project's key, such as PROJ.",
    work_type: 'The work type, as show_project names it.',
    summary: 'The title: one imperative line.',
    description: 'The description, in markdown.',
  },
  optionalInputs: {
    site: SITE_INPUT,
    parent: 'The parent work item key, such as PROJ-123, for a sub-task or a child item.',
    blocked_by:
      'The work items the new item is blocked by, as keys separated by commas, such as PROJ-1, PROJ-2. Each is linked to the new item once it is created.',
    blocks:
      'The work items the new item blocks, as keys separated by commas, such as PROJ-1, PROJ-2. Each is linked to the new item once it is created.',
    choice: CHOICE_INPUT,
  },
  fieldValueInputs: {
    fields:
      'Each field show_project lists for the work type, by its name, to its value, or to a list of values for a field that takes several. A value keeps its line breaks.',
  },
});

type CreateInput = ToolInput<
  'project' | 'work_type' | 'summary' | 'description',
  'site' | 'parent' | 'blocked_by' | 'blocks' | 'choice',
  'fields'
>;

export function answerCreateWorkItem(
  $: EngineInterface,
  given: Readonly<Record<string, unknown>>,
): Promise<{ result: string } | { deny: string }> {
  return answerTool($, CREATE_WORK_ITEM, { given, run: (input) => createWorkItem($, input) });
}

async function createWorkItem($: EngineInterface, input: CreateInput): Promise<Outcome> {
  const settled = await settleDraft($, input);
  if (settled.kind !== 'draft') return settled;
  const { draft } = settled;
  if (await showDraft($, draft, callWithoutChoice(CREATE_WORK_ITEM.spec.name, input))) {
    return {
      kind: 'done',
      summary: 'Showing the draft in the Jira pane.',
      facts: { project: draft.projectKey, 'work-type': draft.workType },
      items: [],
      steps: [],
      caveats: [],
    };
  }
  return {
    kind: 'unavailable',
    cause: 'dependency',
    message:
      'The Jira pane cannot be shown, so the user cannot review the draft. Nothing was created.',
    steps: [],
    next: 'Ask the user to make room for the Jira pane, such as by widening the terminal, then call create_work_item again.',
  };
}

type Settled = { kind: 'draft'; draft: HeldDraft } | Exclude<Outcome, { kind: 'done' }>;

/** The draft checked against the project's configuration, re-read from Jira once where the stored one refuses it, and its links checked against the site. Writes nothing to Jira. */
async function settleDraft($: EngineInterface, input: CreateInput): Promise<Settled> {
  const projectKey = input.project.trim().toUpperCase();
  if (!PROJECT_KEY.test(projectKey)) {
    return refused(
      'invalid',
      `"${input.project.trim()}" is not a project key.`,
      'Pass one such as PROJ.',
    );
  }
  const parentKey = input.parent?.trim().toUpperCase();
  if (parentKey !== undefined && !WORK_ITEM_KEY.test(parentKey)) {
    return refused(
      'invalid',
      `"${input.parent?.trim()}" is not a work item key.`,
      'Pass one such as PROJ-123.',
    );
  }
  const call = callWithoutChoice(CREATE_WORK_ITEM.spec.name, input);
  const retry = callWith(CREATE_WORK_ITEM.spec.name, input);
  try {
    const store = await sessionWorkItemStore($);
    const onSite = await siteOfProject(store, projectKey, { named: input.site, retry });
    if (onSite.kind === 'undecided')
      return await decideSite($, {
        subject: 'project',
        key: projectKey,
        nextCall: call,
      });
    if (onSite.kind !== 'on-site') return onSite;
    const { siteUrl } = onSite;
    const capture = await store.captureProjectConfiguration(siteUrl, projectKey);
    if (capture.kind !== 'stored') {
      return connectorUnread({
        what: `${projectKey}'s configuration could not be read from Jira`,
        consequence: 'nothing was created',
        reason: capture.message,
        retry,
      });
    }
    const project = { siteUrl, projectKey, parentKey, configuration: capture.configuration };
    const checked = await checkedOnSite(store, { input, call }, project);
    if (checked.kind !== 'draft') return checked;
    const blocking = await settleBlocking($, siteUrl, { input, call, retry });
    if (blocking.kind !== 'settled') return blocking;
    return { kind: 'draft', draft: { ...checked.draft, blocking: blocking.blocking } };
  } catch (error) {
    return storeUnreadable(projectKey, error, retry);
  }
}

type CheckedDraft = { kind: 'draft'; draft: Omit<HeldDraft, 'blocking'> } | Refused;

/** Checked against the stored configuration, then once against one re-read from Jira where that refuses the draft. */
async function checkedOnSite(
  store: Pick<WorkItemStore, 'rereadProjectConfiguration'>,
  asked: Asked,
  project: ProjectOnSite,
): Promise<CheckedDraft> {
  const checked = checkedDraft(asked, project);
  if (checked.kind === 'draft') return checked;
  const reread = await store.rereadProjectConfiguration(project.siteUrl, project.projectKey);
  if (reread.kind !== 'stored') return checked;
  return checkedDraft(asked, { ...project, configuration: reread.configuration });
}

interface Asked {
  input: CreateInput;
  /** The call without a `choice`, every input named. */
  call: string;
}

interface ProjectOnSite {
  siteUrl: string;
  projectKey: string;
  parentKey: string | undefined;
  configuration: ProjectConfiguration;
}

function checkedDraft(
  { input, call }: Asked,
  { siteUrl, projectKey, parentKey, configuration }: ProjectOnSite,
): CheckedDraft {
  const workType = findWorkType(configuration.workTypes, input.work_type);
  if (workType === undefined) {
    const names = configuration.workTypes.map((each) => each.name).join(', ');
    return refused(
      'invalid',
      `"${input.work_type.trim()}" is not a work type of ${projectKey}. Its work types are: ${names}.`,
      `Pick one with the user, then ${call}, with \`work_type\` as it.`,
    );
  }
  const fields = checkDraftFields(workType, input.fields ?? {});
  if (fields.kind === 'rejected') {
    return refused(
      'invalid',
      fields.message,
      `Ask the user for the value, then ${call}, with it in \`fields\`.`,
    );
  }
  return {
    kind: 'draft',
    draft: {
      siteUrl,
      projectKey,
      workType: workType.name,
      summary: input.summary.trim(),
      description: input.description,
      ...(parentKey === undefined ? {} : { parentKey }),
      fields: fields.fields,
    },
  };
}

function findWorkType(
  workTypes: readonly ProjectWorkType[],
  given: string,
): ProjectWorkType | undefined {
  return workTypes.find((workType) => sameName(workType.name, given));
}

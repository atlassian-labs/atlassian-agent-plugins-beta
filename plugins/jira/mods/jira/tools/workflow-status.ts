import type { EngineInterface } from 'claude-code';

import { isRecord, type StoredWorkItem } from '../store/index';

/** What a status the user chose for a workflow is used for: the move a work summary makes, or the move a claim makes. */
type StatusPurpose = 'review' | 'in-progress';

/** The store key the statuses chosen for a purpose are kept under, by site, project and work type. */
const STORE_KEYS: Record<StatusPurpose, string> = {
  review: 'reviewStatuses',
  'in-progress': 'inProgressStatuses',
};

/** A work item's site, project and work type, which share one workflow. */
interface Workflow {
  siteUrl: string;
  projectKey: string;
  workType: string;
}

export function workflowOf(item: Pick<StoredWorkItem, 'siteUrl' | 'key' | 'type'>): Workflow {
  const [projectKey = ''] = item.key.split('-');
  return { siteUrl: item.siteUrl, projectKey, workType: item.type.name };
}

/** The status the user chose for the workflow; undefined where they have chosen none. */
export async function rememberedStatus(
  $: EngineInterface,
  purpose: StatusPurpose,
  workflow: Workflow,
): Promise<string | undefined> {
  const status = (await storedStatuses($, purpose))[idOf(workflow)];
  return typeof status === 'string' ? status : undefined;
}

export async function rememberStatus(
  $: EngineInterface,
  purpose: StatusPurpose,
  { workflow, status }: { workflow: Workflow; status: string },
): Promise<void> {
  await $.store.set(STORE_KEYS[purpose], {
    ...(await storedStatuses($, purpose)),
    [idOf(workflow)]: status,
  });
}

async function storedStatuses(
  $: EngineInterface,
  purpose: StatusPurpose,
): Promise<Record<string, unknown>> {
  const stored = await $.store.get(STORE_KEYS[purpose]);
  return isRecord(stored) ? stored : {};
}

function idOf({ siteUrl, projectKey, workType }: Workflow): string {
  return `${siteUrl} ${projectKey} ${workType}`;
}

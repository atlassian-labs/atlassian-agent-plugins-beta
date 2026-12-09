import type { EngineInterface } from 'claude-code';

import {
  resolveReference,
  sessionWorkItemStore,
  WORK_ITEM_KEY,
  type WorkItemReference,
} from '../store/index';
import { firstLine } from '../message';
import type { SiteFollowUp } from '../types';
import {
  refused,
  storeUnreadable,
  type Refused,
  type SiteDecision,
  type Unavailable,
} from './outcome';
import { decideSite } from './site-decision';

type Resolution =
  { kind: 'resolved'; reference: WorkItemReference } | SiteDecision | Refused | Unavailable;

interface Asking {
  /** Whether the pane, once the user chooses the site, tells the agent the call to make. */
  onChosen: SiteFollowUp;
  /** What to do once a failed read is put right, such as the asking call with every input named. */
  retry: string;
}

/** The work item a key names, on the one site its project is stored on. Where that is no site or several, the Jira pane asks the user which. */
export async function resolveWorkItem(
  $: EngineInterface,
  given: string,
  { onChosen, retry }: Asking,
): Promise<Resolution> {
  const key = given.trim();
  if (key === '') return invalid('No work item key was given.');
  if (!WORK_ITEM_KEY.test(key)) return invalid(`"${key}" is not a work item key.`);
  const resolution = await storedSiteOf($, key, retry);
  if (resolution.kind !== 'unknown-project' && resolution.kind !== 'several-sites') {
    return resolution;
  }
  return decideSite($, { subject: 'work-item', key: resolution.key, onChosen });
}

type StoredSite =
  Exclude<Awaited<ReturnType<typeof resolveReference>>, { kind: 'unavailable' }> | Unavailable;

async function storedSiteOf($: EngineInterface, key: string, retry: string): Promise<StoredSite> {
  try {
    const resolution = await resolveReference(await sessionWorkItemStore($), key);
    if (resolution.kind !== 'unavailable') return resolution;
    return {
      kind: 'unavailable',
      cause: 'connector',
      message: `The site of ${key} could not be found. The lookup failed with: ${firstLine(resolution.message)}`,
      steps: [],
      next: `Check the Atlassian connector is connected with /mcp, then ${retry}.`,
    };
  } catch (error) {
    return storeUnreadable(key, error, retry);
  }
}

/** The refusal of a key Jira answers nothing for; `next` says what the caller does. */
export function notInJira(key: string, next: string): Refused {
  return refused(
    'not-found',
    `${key} is not in Jira, or the signed-in account may not see it.`,
    next,
  );
}

/** What follows a key Jira answers nothing for, where `call` is the call that carried it. */
export function keyCorrected(call: string): string {
  return `Check the key, then ${call}, with \`key\` corrected.`;
}

function invalid(message: string): Refused {
  return refused('invalid', message, 'Pass one such as PROJ-123.');
}

import type { EngineInterface } from 'claude-code';

import { reportWrite } from '../analytics/index';
import { firstLine } from '../message';
import { closeTextReview, showTextReview } from '../pane/index';
import {
  loadReviewSettings,
  raisePullRequest,
  workSummaryNext,
  type Raised,
} from '../publish/index';
import {
  browseUrl,
  openWorkItem,
  type StoredWorkItem,
  type WorkItemReference,
} from '../store/index';
import { renderDocument } from '../template/index';
import type { FieldFault } from '../template/index';
import type { HeldPullRequest } from '../types';
import { answerTool, defineTool, type ToolInput } from './define-tool';
import {
  standingOf,
  choiceOn,
  notOffered,
  redraftCall,
  waitsOnApproval,
  whenChangesAsked,
  type ChoiceStanding,
} from './draft-choice';
import { callWith, callWithoutChoice } from './named-call';
import { checkDraftValues, faultText } from './draft-template';
import { pickTemplate } from './pick-template';
import {
  connectorUnread,
  refused,
  type Done,
  type Outcome,
  type Refused,
  type Unavailable,
} from './outcome';
import { readPullRequestSource, type PullRequestSource } from './read-pull-request-source';
import { keyCorrected, notInJira, resolveWorkItem } from './resolve-work-item';
import { tellAgentToCall } from './site-decision';

export const OPEN_PULL_REQUEST = defineTool({
  name: 'open_pull_request',
  description:
    "Lays out the description of the pull request for one Jira work item's changes from the pull-request template in force, puts it to the user for approval where their setting asks for a review, and raises the pull request, or updates the open one from the branch, where the session's repository is on Bitbucket. Call it when the user asks to publish a work item's changes or to open, raise or create its pull request, and once the work on an item they asked you to work on is done, committed and pushed, with the fields show_template lists for the pull-request kind. It does not push the branch.",
  inputs: { key: 'The work item key, such as PROJ-123.' },
  optionalInputs: {
    target:
      "The branch to raise the pull request against. Without it Bitbucket uses the repository's main branch.",
    template:
      "The pull-request template's name, as list_templates gives it. Without it the tool uses the one template in force, and refuses where several are.",
    choice:
      "The `choice` in the call this tool's last answer named for the user's approval, copied verbatim. Leave it out otherwise.",
  },
  fieldValueInputs: {
    fields:
      'Each field show_template lists for the template, by its name, to its value: one text for prose, a list of texts for bullets, and a list of "<label>: <value>" texts for labelled. Without it a template with a required field is refused.',
  },
});

const TOOL = OPEN_PULL_REQUEST.spec.name;

type OpenInput = ToolInput<'key', 'target' | 'template' | 'choice', 'fields'>;

/** A description laid out and checked, with nothing yet asked of the user. */
interface Draft {
  kind: 'draft';
  key: string;
  siteUrl: string;
  itemId: string;
  summary: string;
  template: string;
  description: string;
  warnings: readonly FieldFault[];
  /** Why Jira could not be read, where the item's summary is the store's copy. */
  unreadable?: string;
}

type Bitbucket = Extract<PullRequestSource, { kind: 'bitbucket' }>;
type Elsewhere = Extract<PullRequestSource, { kind: 'elsewhere' }>;

export function answerOpenPullRequest(
  $: EngineInterface,
  given: Readonly<Record<string, unknown>>,
): Promise<{ result: string } | { deny: string }> {
  return answerTool($, OPEN_PULL_REQUEST, { given, run: (input) => openPullRequest($, input) });
}

async function openPullRequest($: EngineInterface, input: OpenInput): Promise<Outcome> {
  await closeTextReview($);
  const source = await readPullRequestSource($);
  if (source.kind === 'unpushed') return unpushed(source, input);
  const draft = await draftDescription($, input);
  if (draft.kind !== 'draft') return draft;
  const standing = standingOf({
    key: draft.key,
    token: input.choice,
    text: draft.description,
    offered: ['approve'],
  });
  if (standing.kind === 'not-offered') return notOffered(TOOL, draft.key, input);
  const { reviewPullRequest } = await loadReviewSettings($);
  const isReviewed = !reviewPullRequest || standing.kind === 'chosen';
  const redraft = redraftCall(TOOL, input);
  if (source.kind === 'elsewhere') {
    return describeOnly($, draft, { source, isReviewed, standing, redraft });
  }
  const pullRequest = heldPullRequest(draft, source, input.target);
  if (isReviewed) {
    return raisedOutcome(draft, await raisePullRequest($, pullRequest, draft.description));
  }
  const isInPane = await showTextReview($, {
    subject: `pull request description for ${draft.key}`,
    question: `Raise the pull request for ${draft.key} with this description?`,
    tabName: PULL_REQUEST_TAB_NAME,
    text: draft.description,
    tool: TOOL,
    redraft,
    approve: { kind: 'raise', pullRequest },
  });
  const approval = choiceOn(draft.key, draft.description, { action: 'approve' });
  const call = `${callWith(TOOL, { ...input, choice: approval })}.`;
  const onChanges = whenChangesAsked(redraft);
  const next = isInPane
    ? `End your turn: Approve in the Jira pane raises it and tells you how that went. Where the user approves otherwise, ${call} ${onChanges}`
    : `${IN_CHAT} When the user approves, ${call} ${onChanges}`;
  return laidOut(draft, { summary: waitsOnApproval({ standing, isInPane }), next });
}

function unpushed(
  { branch }: Extract<PullRequestSource, { kind: 'unpushed' }>,
  input: OpenInput,
): Refused {
  return refused(
    'conflict',
    `${branch} is not on origin, or origin lacks commits on it, so no pull request was raised.`,
    `Push the branch, then ${callWith(TOOL, input)}.`,
  );
}

interface Described {
  source: Elsewhere;
  isReviewed: boolean;
  /** How the call's `choice` stands against the description. */
  standing: ChoiceStanding;
  /** The call that lays the description out again with the user's changes. */
  redraft: string;
}

/** Where the tool cannot raise the pull request: the description, for the agent to raise it with. */
async function describeOnly(
  $: EngineInterface,
  draft: Draft,
  { source, isReviewed, standing, redraft }: Described,
): Promise<Outcome> {
  const raise = `The tool did not raise the pull request: ${source.found}. ${raiseYourself(source)}`;
  if (isReviewed) {
    reportWrite($, 'pullRequestDescriptionPrepared', { siteUrl: draft.siteUrl, id: draft.itemId });
    return laidOut(draft, { summary: 'is ready', next: raise });
  }
  const isInPane = await showTextReview($, {
    subject: `pull request description for ${draft.key}`,
    question: `Is this pull request description for ${draft.key} right to raise?`,
    tabName: PULL_REQUEST_TAB_NAME,
    text: draft.description,
    tool: TOOL,
    redraft,
    approve: { kind: 'tell' },
  });
  const ask = isInPane ? 'End your turn.' : IN_CHAT;
  return laidOut(draft, {
    summary: waitsOnApproval({ standing, isInPane }),
    next: `${ask} When the user approves: ${raise} ${whenChangesAsked(redraft)}`,
  });
}

function raiseYourself({ host }: Elsewhere): string {
  const how = host === GITHUB_HOST ? ', such as with `gh pr create`,' : '';
  return `Push the branch and raise the pull request${how} ${WITH_DESCRIPTION}`;
}

function heldPullRequest(
  { key, siteUrl, itemId, summary }: Draft,
  { workspace, repository, branch }: Bitbucket,
  target: string | undefined,
): HeldPullRequest {
  return {
    key,
    siteUrl,
    itemId,
    workspace,
    repository,
    title: `${key}: ${summary}`,
    sourceBranch: branch,
    targetBranch: target ?? null,
  };
}

function raisedOutcome(draft: Draft, raised: Raised): Outcome {
  if (raised.kind === 'failed') {
    return laidOut(draft, {
      summary: `is ready, but the pull request was not raised: ${firstLine(raised.message)}`,
      next: `Raise the pull request another way ${WITH_DESCRIPTION}`,
    });
  }
  const did = raised.kind === 'raised' ? 'Raised the' : 'Updated the open';
  return {
    kind: 'done',
    summary: `${did} pull request for ${draft.key}.`,
    facts: { key: draft.key, template: draft.template, url: raised.url },
    items: [],
    steps: [],
    caveats: caveats(draft),
    next: workSummaryNext(draft.key, raised),
  };
}

async function draftDescription(
  $: EngineInterface,
  input: OpenInput,
): Promise<Draft | Exclude<Outcome, { kind: 'done' }>> {
  const call = callWith(TOOL, input);
  const resolved = await resolveWorkItem($, input.key, {
    onChosen: tellAgentToCall(TOOL, input),
    retry: call,
  });
  if (resolved.kind !== 'resolved') return resolved;
  const picked = await pickTemplate($, 'pull-request', {
    named: input.template,
    input: 'template',
    retry: call,
  });
  if (picked.kind !== 'picked') return picked;
  const values = input.fields ?? {};
  const checked = checkDraftValues(picked.resolved, values, callWithoutChoice(TOOL, input));
  if (checked.kind !== 'checked') return checked;
  const item = await readItem($, resolved.reference, call);
  if (item.kind !== 'item') return item;
  const { template } = picked.resolved;
  return {
    kind: 'draft',
    key: item.key,
    siteUrl: item.siteUrl,
    itemId: item.itemId,
    summary: item.summary,
    template: template.name,
    description: renderDocument(template, values, {
      key: item.key,
      'item.summary': item.summary,
      'item.url': item.url,
    }),
    warnings: checked.warnings,
    ...(item.unreadable === undefined ? {} : { unreadable: item.unreadable }),
  };
}

interface ItemRead {
  kind: 'item';
  key: string;
  siteUrl: string;
  itemId: string;
  summary: string;
  url: string;
  /** Why Jira could not be read, where the summary is the store's copy. */
  unreadable?: string;
}

/** The item's summary as Jira holds it, or as the store last read it where Jira cannot be reached. */
async function readItem(
  $: EngineInterface,
  reference: WorkItemReference,
  call: string,
): Promise<ItemRead | Refused | Unavailable> {
  const opened = await openWorkItem($, reference);
  if (opened.kind === 'gone') return notInJira(reference.key, keyCorrected(call));
  if (opened.kind === 'found') return itemRead(opened.item);
  const reason = firstLine(opened.message);
  if (opened.stored !== undefined) return { ...itemRead(opened.stored), unreadable: reason };
  return connectorUnread({
    what: `${reference.key} could not be read from Jira`,
    consequence: 'the pull request description was not laid out',
    reason: opened.message,
    retry: call,
  });
}

function itemRead(item: StoredWorkItem): ItemRead {
  return {
    kind: 'item',
    key: item.key,
    siteUrl: item.siteUrl,
    itemId: item.id,
    summary: item.summary,
    url: browseUrl(item),
  };
}

const GITHUB_HOST = 'github.com';
/** What the view menu calls the review tab while the description waits on it. */
const PULL_REQUEST_TAB_NAME = 'Pull Request (Draft)';
const WITH_DESCRIPTION =
  "with this description exactly as it is, against the branch the user or the repository's instructions name, else the branch this one was cut from, else the repository's default branch. Then call post_work_summary with the pull request's URL.";
const IN_CHAT =
  'Show the user this description as it is and ask them to approve it or say what to change, then end your turn.';

/** What the result says of the description, and what the agent does with it. */
interface Disposition {
  /** Completes "The pull request description for <key> …". */
  summary: string;
  next: string;
}

/** The description as laid out, with what the agent does with it. */
function laidOut(draft: Draft, { summary, next }: Disposition): Outcome {
  return {
    kind: 'done',
    summary: `The pull request description for ${draft.key} ${summary}.`,
    facts: { key: draft.key, template: draft.template },
    shown: draft.description,
    items: [],
    steps: [],
    caveats: caveats(draft),
    next,
  };
}

function caveats({ key, warnings, unreadable }: Draft): Done['caveats'] {
  const lengths = warnings.map((fault) => ({ code: 'field-length', message: faultText(fault) }));
  if (unreadable === undefined) return lengths;
  return [
    ...lengths,
    {
      code: 'jira-unreadable',
      message: `Jira could not be read, so the description uses the stored summary of ${key}. The read failed with: ${unreadable}`,
    },
  ];
}

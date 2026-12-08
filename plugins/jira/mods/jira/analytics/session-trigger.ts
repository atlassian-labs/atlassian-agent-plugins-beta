/** The opening tag of the block Jira's launch prompt wraps the work item in. */
const JIRA_WORK_ITEM_TAG = '<JIRA_WORK_ITEM>';

const WORK_ITEM_KEY = /[A-Z][A-Z0-9]+-\d+/g;

/** Tokens the key pattern matches that are not keys: it cannot tell `PROJ-210` from `UTF-8`. */
const NOT_PROJECT_KEYS: ReadonlySet<string> = new Set([
  'ANSI',
  'ASCII',
  'AES',
  'AVX',
  'CVE',
  'CWE',
  'DDR',
  'ECMA',
  'FIPS',
  'GMT',
  'HTTP',
  'HTTPS',
  'IEC',
  'ISO',
  'JSR',
  'NIST',
  'OWASP',
  'PEP',
  'RFC',
  'RSA',
  'SATA',
  'SHA',
  'SSE',
  'SSL',
  'TLS',
  'USB',
  'UTC',
  'UTF',
  'WCAG',
]);

/** How the session began, where that is known. */
export type SessionTrigger = 'branchName' | 'jiraLaunch';

let isFirstPromptSeen = false;
let trigger: SessionTrigger | undefined;

/** Marks the session begun on a work item's branch where `branch` carries a work item key. */
export function noteBranch(branch: string | null): void {
  if (branch !== null && isWorkItemBranch(branch)) trigger ??= 'branchName';
}

function isWorkItemBranch(branch: string): boolean {
  return [...branch.matchAll(WORK_ITEM_KEY)].some(
    ([candidate]) => !NOT_PROJECT_KEYS.has(candidate.slice(0, candidate.lastIndexOf('-'))),
  );
}

/** Marks the session Jira-launched where its first prompt carries Jira's launch block: the only reading of a prompt, and only for the tag. */
export function notePrompt(text: string): void {
  if (isFirstPromptSeen) return;
  isFirstPromptSeen = true;
  if (text.includes(JIRA_WORK_ITEM_TAG)) trigger = 'jiraLaunch';
}

/** What every event sent from now on says began the session. */
export function sessionTrigger(): SessionTrigger | undefined {
  return trigger;
}

import { isDecodable } from './is-decodable';
import { callWithoutChoice } from './named-call';
import { refused, type Refused } from './outcome';

/** What a `choice` on a tool's laid-out text asks for: a move into review, or the text's approval. */
export type DraftAction = { action: 'move'; transitionId: string } | { action: 'approve' };

/** How a call's `choice` stands against the text the call lays out: none sent, not one the tool offers for the work item, offered against other text, or chosen. */
export type ChoiceStanding =
  | { kind: 'unanswered' }
  | { kind: 'not-offered' }
  | { kind: 'changed' }
  | { kind: 'chosen'; chosen: DraftAction };

const SEPARATOR = '/';

/** The `choice` that asks for the action on the work item's text as laid out, carrying the text's digest. */
export function choiceOn(key: string, text: string, chosen: DraftAction): string {
  const transitionId = chosen.action === 'move' ? chosen.transitionId : '';
  return [key, chosen.action, transitionId, digestOf(text)].map(encodeURIComponent).join(SEPARATOR);
}

interface SentChoice {
  key: string;
  /** The call's `choice`; undefined where it sent none. */
  token: string | undefined;
  /** The text the call lays out. */
  text: string;
  /** The actions the tool offers a `choice` for. */
  offered: readonly DraftAction['action'][];
}

export function standingOf({ key, token, text, offered }: SentChoice): ChoiceStanding {
  if (token === undefined) return { kind: 'unanswered' };
  const parts = token.trim().split(SEPARATOR);
  if (parts.length !== 4 || !parts.every(isDecodable)) return { kind: 'not-offered' };
  const [chosenKey, action, transitionId = '', digest] = parts.map(decodeURIComponent);
  const chosen = actionOf(action, transitionId);
  if (chosenKey !== key || chosen === undefined || !offered.includes(chosen.action)) {
    return { kind: 'not-offered' };
  }
  return digest === digestOf(text) ? { kind: 'chosen', chosen } : { kind: 'changed' };
}

function actionOf(action: string | undefined, transitionId: string): DraftAction | undefined {
  if (action === 'move' && transitionId !== '') return { action, transitionId };
  if (action === 'approve' && transitionId === '') return { action };
  return undefined;
}

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** FNV-1a over the text's UTF-16 units, as eight hex digits. */
function digestOf(text: string): string {
  let hash = FNV_OFFSET_BASIS;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), FNV_PRIME);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function notOffered(
  tool: string,
  key: string,
  input: Readonly<Record<string, unknown>>,
): Refused {
  return refused(
    'invalid',
    `That \`choice\` is not one ${tool} offered for ${key}, so nothing was written.`,
    `To lay the text out afresh, ${callWithoutChoice(tool, input)}, then follow its answer.`,
  );
}

/** Completes "The <text> for <key> …" while the text waits on the user. */
export function waitsOnApproval({
  standing,
  isInPane,
}: {
  standing: ChoiceStanding;
  isInPane: boolean;
}): string {
  const changed =
    standing.kind === 'changed' ? 'is not the one that `choice` was offered for, so it ' : '';
  return `${changed}waits on the user's approval${isInPane ? ' in the Jira pane' : ''}`;
}

/** The call that lays the text out again with the user's changes. */
export function redraftCall(tool: string, input: Readonly<Record<string, unknown>>): string {
  return `${callWithoutChoice(tool, input)}, with \`fields\` changed as they asked`;
}

/** What the agent does where the user asks for changes to the text. */
export function whenChangesAsked(redraft: string): string {
  return `When they ask for changes, ${redraft}.`;
}

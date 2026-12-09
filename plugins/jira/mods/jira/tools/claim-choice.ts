import type { Status, User } from '../store/index';
import { isDecodable } from './is-decodable';

/** What an option of a claim's decision stands for, and the item it was offered against. */
export interface ClaimChoice {
  key: string;
  /** `unasked` where the item was not someone else's. */
  assignee: 'take-over' | 'keep' | 'stop' | 'unasked';
  /** Absent where the status to move to was not asked. */
  transitionId?: string;
  /** The assignee's account id when the option was offered; empty where there was none. */
  assigneeIdWas: string;
  statusIdWas: string;
  /** Keys of the unresolved blockers the user chose to claim the item despite; empty where none were shown. */
  claimedDespite: readonly string[];
  /** The in-progress status the claim was asked to move the item to; absent where none was named. */
  namedStatus?: string;
}

const ASSIGNEE_ANSWERS: readonly ClaimChoice['assignee'][] = [
  'take-over',
  'keep',
  'stop',
  'unasked',
];

const SEPARATOR = '/';
const KEY_SEPARATOR = ',';

/** The item's assignee and status as a choice records them. */
export function offeredAgainst(item: { assignee?: User; status: Status }) {
  return { assigneeIdWas: item.assignee?.accountId ?? '', statusIdWas: item.status.id };
}

export function encodeClaimChoice(choice: ClaimChoice): string {
  return [
    choice.key,
    choice.assignee,
    choice.transitionId ?? '',
    choice.assigneeIdWas,
    choice.statusIdWas,
    choice.claimedDespite.join(KEY_SEPARATOR),
    choice.namedStatus ?? '',
  ]
    .map(encodeURIComponent)
    .join(SEPARATOR);
}

/** Undefined for text that `encodeClaimChoice` did not write. */
export function decodeClaimChoice(token: string): ClaimChoice | undefined {
  const parts = token.trim().split(SEPARATOR);
  if (parts.length !== 7 || !parts.every(isDecodable)) return undefined;
  const [
    key = '',
    answer,
    transitionId,
    assigneeIdWas = '',
    statusIdWas = '',
    claimedDespite,
    namedStatus,
  ] = parts.map(decodeURIComponent);
  const assignee = ASSIGNEE_ANSWERS.find((known) => known === answer);
  if (assignee === undefined) return undefined;
  return {
    key,
    assignee,
    ...(transitionId === '' ? {} : { transitionId }),
    assigneeIdWas,
    statusIdWas,
    claimedDespite: claimedDespite ? claimedDespite.split(KEY_SEPARATOR) : [],
    ...(namedStatus ? { namedStatus } : {}),
  };
}

import type { Status, Transition } from '../store/index';
import { sameName } from './same-name';

/** A status whose name says the item is in review. */
const REVIEW_STATUS = /review/i;

export type ReviewMove =
  | { kind: 'transition'; transition: Transition }
  /** The item is complete, or already in a review status. */
  | { kind: 'stay' }
  /** The workflow offers no move into a review status. */
  | { kind: 'none' }
  | { kind: 'ask'; candidates: readonly Transition[] };

/** What settles the move where several statuses fit: the transition a `choice` named, then the status remembered for the project and work type. */
export interface ReviewMoveAnswers {
  transitionId?: string;
  rememberedStatus?: string;
}

/** The move into review of an item whose pull request is open, or the question to settle first. Pure. */
export function planReviewMove(
  status: Status,
  transitions: readonly Transition[],
  { transitionId, rememberedStatus }: ReviewMoveAnswers,
): ReviewMove {
  if (status.category === 'done' || REVIEW_STATUS.test(status.name)) return { kind: 'stay' };
  const candidates = transitions.filter(({ to }) => REVIEW_STATUS.test(to.name));
  const [only, ...others] = candidates;
  if (only === undefined) return { kind: 'none' };
  if (others.length === 0) return { kind: 'transition', transition: only };
  const settled =
    candidates.find(({ id }) => id === transitionId) ??
    candidates.find(
      ({ to }) => rememberedStatus !== undefined && sameName(to.name, rememberedStatus),
    );
  return settled === undefined
    ? { kind: 'ask', candidates }
    : { kind: 'transition', transition: settled };
}

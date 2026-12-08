import type { Status, Transition, User } from '../store/index';
import { sameName } from './same-name';

/** The live item a claim is planned against. */
export interface ClaimState {
  status: Status;
  /** Absent where the item is unassigned. */
  assignee?: User;
  /** The signed-in account. */
  accountId: string;
  transitions: readonly Transition[];
}

/** What is settled before the plan: a status the user named, the one they chose for the workflow before, and what a `choice` answered. */
export interface ClaimAnswers {
  namedStatus?: string;
  rememberedStatus?: string;
  assignee?: 'take-over' | 'keep';
  transitionId?: string;
}

export type ClaimPlan =
  | { kind: 'ask-assignee'; assignee: User }
  /** `unreachable` is the status named that the item cannot move to. */
  | { kind: 'ask-transition'; candidates: readonly Transition[]; unreachable?: string }
  /** The status named cannot be reached, and nor can any other in-progress one. */
  | { kind: 'unreachable'; namedStatus: string }
  | { kind: 'write'; assigns: boolean; move: Move };

type Question = Extract<ClaimPlan, { kind: 'ask-transition' | 'unreachable' }>;

export type Move =
  | { kind: 'transition'; transition: Transition }
  /** The item is already in the status the claim wants. */
  | { kind: 'stay' }
  /** The workflow offers no transition into an in-progress status. */
  | { kind: 'no-transition' };

/** What a claim of an item that is not complete writes, or the one question to settle first. Asks about the assignee before the status. */
export function planClaim(state: ClaimState, answers: ClaimAnswers): ClaimPlan {
  const isOthers = state.assignee !== undefined && state.assignee.accountId !== state.accountId;
  if (state.assignee !== undefined && isOthers && answers.assignee === undefined) {
    return { kind: 'ask-assignee', assignee: state.assignee };
  }
  const move = planMove(state, answers);
  if (move.kind === 'ask-transition' || move.kind === 'unreachable') return move;
  const assigns = state.assignee === undefined || (isOthers && answers.assignee === 'take-over');
  return { kind: 'write', assigns, move };
}

function planMove(
  { status, transitions }: ClaimState,
  { namedStatus, rememberedStatus, transitionId }: ClaimAnswers,
): Move | Question {
  const candidates = transitions.filter(({ to }) => to.category === 'indeterminate');
  if (transitionId !== undefined) {
    const chosen = candidates.find(({ id }) => id === transitionId);
    if (chosen !== undefined) return { kind: 'transition', transition: chosen };
    return candidates.length === 0
      ? { kind: 'no-transition' }
      : { kind: 'ask-transition', candidates };
  }
  if (namedStatus !== undefined) return planNamedMove(status, candidates, namedStatus);
  if (status.category === 'indeterminate') return { kind: 'stay' };
  const [only] = candidates;
  const settled =
    candidates.length === 1
      ? only
      : candidates.find(
          ({ to }) => rememberedStatus !== undefined && sameName(to.name, rememberedStatus),
        );
  if (settled !== undefined) return { kind: 'transition', transition: settled };
  return candidates.length === 0
    ? { kind: 'no-transition' }
    : { kind: 'ask-transition', candidates };
}

function planNamedMove(
  status: Status,
  candidates: readonly Transition[],
  namedStatus: string,
): Move | Question {
  if (sameName(status.name, namedStatus)) return { kind: 'stay' };
  const named = candidates.find(({ to }) => sameName(to.name, namedStatus));
  if (named !== undefined) return { kind: 'transition', transition: named };
  if (candidates.length === 0) return { kind: 'unreachable', namedStatus };
  return { kind: 'ask-transition', candidates, unreachable: namedStatus };
}

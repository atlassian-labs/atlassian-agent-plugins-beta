import type { Refused } from './outcome';

export const DEFAULT_LIMIT = 20;
const WHOLE_NUMBER = /^\d+$/;

/** How many rows a list tool lists: `limit` as a number, the default where it is left out, or the refusal of one that is not a whole number of 1 or more. */
export function listLimit(limit: string | undefined): number | Refused {
  if (limit === undefined) return DEFAULT_LIMIT;
  const trimmed = limit.trim();
  const count = WHOLE_NUMBER.test(trimmed) ? Number(trimmed) : 0;
  if (count >= 1) return count;
  return {
    kind: 'refused',
    reason: 'invalid',
    message: `"limit" was "${limit}", not a whole number of 1 or more.`,
    steps: [],
    next: `Call it again with "limit" as a whole number of 1 or more, or without it to list ${DEFAULT_LIMIT}.`,
  };
}

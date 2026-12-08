import type { LinkType } from './model/link-type.js';
import type { BlockingLinkType } from './work-item-store.js';

const BLOCKS_NAME = 'Blocks';
const BLOCKED_BY_WORDING = 'is blocked by';

/** The type named Blocks, else the one the user chose, else the only one whose inward wording reads "is blocked by". Pure. */
export function selectBlockingLinkType(
  linkTypes: readonly LinkType[],
  chosenName: string | undefined,
): Exclude<BlockingLinkType, { kind: 'unavailable' }> {
  const named = (name: string) => linkTypes.find((linkType) => sameWords(linkType.name, name));
  const linkType = named(BLOCKS_NAME) ?? (chosenName === undefined ? undefined : named(chosenName));
  if (linkType !== undefined) return { kind: 'found', linkType };
  const candidates = linkTypes.filter((each) => sameWords(each.inward, BLOCKED_BY_WORDING));
  const [only, ...others] = candidates;
  if (only === undefined) return { kind: 'missing' };
  if (others.length === 0) return { kind: 'found', linkType: only };
  return { kind: 'ambiguous', candidates };
}

function sameWords(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

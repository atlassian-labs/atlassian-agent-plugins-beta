import { isDecodable } from './is-decodable';

const LINK_TYPE = 'link-type';
const SEPARATOR = '/';

/** The `choice` that names a link type among the candidates it was offered with. */
export function encodeLinkTypeChoice(chosen: string, offered: readonly string[]): string {
  return [LINK_TYPE, chosen, ...offered].map(encodeURIComponent).join(SEPARATOR);
}

/** The link type the `choice` names and the candidates it was offered with; undefined for text `encodeLinkTypeChoice` did not write. */
export function decodeLinkTypeChoice(
  choice: string,
): { chosen: string; offered: readonly string[] } | undefined {
  const parts = choice.trim().split(SEPARATOR);
  if (parts.length < 3 || !parts.every(isDecodable)) return undefined;
  const [kind, chosen = '', ...offered] = parts.map(decodeURIComponent);
  return kind === LINK_TYPE ? { chosen, offered } : undefined;
}

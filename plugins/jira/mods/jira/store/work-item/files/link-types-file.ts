import type { LinkType } from '../model/link-type.js';
import { decodeEnvelope, encodeEnvelope } from './file-envelope.js';
import type { StoreFiles } from './store-files.js';

/** Undefined where the `link-types.json` at `path` is missing or unreadable. */
export async function readLinkTypes(
  files: StoreFiles,
  path: string,
): Promise<readonly LinkType[] | undefined> {
  const text = await files.read(path);
  const value = text === undefined ? undefined : decodeEnvelope(text);
  if (!Array.isArray(value)) return undefined;
  // Checked to be a list only: the store wrote its entries.
  return value as readonly LinkType[];
}

export function writeLinkTypes(
  files: StoreFiles,
  path: string,
  linkTypes: readonly LinkType[],
): Promise<void> {
  return files.write(path, encodeEnvelope(linkTypes));
}

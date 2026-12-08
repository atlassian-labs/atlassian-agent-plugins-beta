import { decodeEnvelope, encodeEnvelope } from './file-envelope.js';
import type { StoreFiles } from './store-files.js';

/** The name of the link type the user chose to block with; undefined where the `blocking-link-type.json` at `path` is missing or unreadable. */
export async function readBlockingLinkTypeName(
  files: StoreFiles,
  path: string,
): Promise<string | undefined> {
  const text = await files.read(path);
  const value = text === undefined ? undefined : decodeEnvelope(text);
  return typeof value === 'string' ? value : undefined;
}

export function writeBlockingLinkTypeName(
  files: StoreFiles,
  path: string,
  name: string,
): Promise<void> {
  return files.write(path, encodeEnvelope(name));
}

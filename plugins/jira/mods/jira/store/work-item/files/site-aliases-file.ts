import { decodeEnvelope, encodeEnvelope } from './file-envelope.js';
import type { StoreFiles } from './store-files.js';

/** Empty where the `aliases.json` at `path` is missing or unreadable. */
export async function readSiteAliases(files: StoreFiles, path: string): Promise<readonly string[]> {
  const text = await files.read(path);
  const value = text === undefined ? undefined : decodeEnvelope(text);
  if (!Array.isArray(value)) return [];
  return value.filter((alias): alias is string => typeof alias === 'string');
}

export function writeSiteAliases(
  files: StoreFiles,
  path: string,
  aliases: readonly string[],
): Promise<void> {
  return files.write(path, encodeEnvelope(aliases));
}

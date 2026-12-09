import { readBlockingLinkTypeName } from './files/blocking-link-type-file.js';
import { writeLinkTypes } from './files/link-types-file.js';
import { blockingLinkTypePath, linkTypesPath } from './files/paths.js';
import { selectBlockingLinkType } from './select-blocking-link-type.js';
import type { StoreContext } from './store-context.js';
import type { BlockingLinkType } from './work-item-store.js';

/** Reads the site's link types from Jira and stores them in place of any stored ones. A failed read writes nothing. */
export async function rereadBlockingLinkType(
  context: StoreContext,
  siteUrl: string,
): Promise<BlockingLinkType> {
  const read = await context.reader.readLinkTypes(siteUrl);
  if (read.kind !== 'link-types') return { kind: 'unavailable', message: read.message };
  await writeLinkTypes(context.files, linkTypesPath(context.root, siteUrl), read.linkTypes);
  const chosenName = await readBlockingLinkTypeName(
    context.files,
    blockingLinkTypePath(context.root, siteUrl),
  );
  return selectBlockingLinkType(read.linkTypes, chosenName);
}

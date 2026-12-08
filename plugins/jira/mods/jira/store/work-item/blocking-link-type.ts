import { readBlockingLinkTypeName } from './files/blocking-link-type-file.js';
import { readLinkTypes } from './files/link-types-file.js';
import { blockingLinkTypePath, linkTypesPath } from './files/paths.js';
import { rereadBlockingLinkType } from './reread-blocking-link-type.js';
import { selectBlockingLinkType } from './select-blocking-link-type.js';
import type { StoreContext } from './store-context.js';
import type { BlockingLinkType } from './work-item-store.js';

/** Reads the site's link types from Jira only where none are stored. */
export async function blockingLinkType(
  context: StoreContext,
  siteUrl: string,
): Promise<BlockingLinkType> {
  const stored = await readLinkTypes(context.files, linkTypesPath(context.root, siteUrl));
  if (stored === undefined) return rereadBlockingLinkType(context, siteUrl);
  const chosenName = await readBlockingLinkTypeName(
    context.files,
    blockingLinkTypePath(context.root, siteUrl),
  );
  return selectBlockingLinkType(stored, chosenName);
}

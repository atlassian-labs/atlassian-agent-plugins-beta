import { writeBlockingLinkTypeName } from './files/blocking-link-type-file.js';
import { blockingLinkTypePath } from './files/paths.js';
import type { StoreContext } from './store-context.js';

/** Keeps the user's pick of the site's blocking link type, for where its types leave it ambiguous. */
export function chooseBlockingLinkType(
  context: StoreContext,
  siteUrl: string,
  linkTypeName: string,
): Promise<void> {
  return writeBlockingLinkTypeName(
    context.files,
    blockingLinkTypePath(context.root, siteUrl),
    linkTypeName,
  );
}

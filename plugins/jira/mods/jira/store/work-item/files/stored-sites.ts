import { sitesDirectory, siteUrlOfDirectory } from './paths.js';
import type { StoreFiles } from './store-files.js';

export async function storedSiteUrls(files: StoreFiles, root: string): Promise<string[]> {
  return (await files.listDirectories(sitesDirectory(root))).map(siteUrlOfDirectory);
}

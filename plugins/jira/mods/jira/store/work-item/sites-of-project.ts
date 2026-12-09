import { configurationPath, projectPath } from './files/paths.js';
import { storedSiteUrls } from './files/stored-sites.js';
import type { StoreContext } from './store-context.js';

/** The sites holding a `project.json` or a `configuration.json` for this key. */
export async function sitesOfProject(
  context: StoreContext,
  projectKey: string,
): Promise<readonly string[]> {
  const { files, root } = context;
  const siteUrls = await storedSiteUrls(files, root);
  const held = await Promise.all(
    siteUrls.map(
      async (siteUrl) =>
        (await files.exists(projectPath(root, siteUrl, projectKey))) ||
        files.exists(configurationPath(root, siteUrl, projectKey)),
    ),
  );
  return siteUrls.filter((_, index) => held[index]);
}

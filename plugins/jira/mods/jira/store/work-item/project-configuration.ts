import { configurationPath } from './files/paths.js';
import { readProjectConfiguration } from './files/project-configuration-file.js';
import type { ProjectConfiguration } from './model/project-configuration.js';
import type { StoreContext } from './store-context.js';

export function projectConfiguration(
  context: StoreContext,
  siteUrl: string,
  projectKey: string,
): Promise<ProjectConfiguration | undefined> {
  return readProjectConfiguration(
    context.files,
    configurationPath(context.root, siteUrl, projectKey),
  );
}

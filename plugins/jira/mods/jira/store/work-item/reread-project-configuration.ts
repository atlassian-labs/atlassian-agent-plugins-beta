import { configurationPath } from './files/paths.js';
import { writeProjectConfiguration } from './files/project-configuration-file.js';
import type { ProjectConfiguration } from './model/project-configuration.js';
import type { StoreContext } from './store-context.js';
import type { ConfigurationCapture } from './work-item-store.js';

/** Reads the project's configuration from Jira and stores it in place of any stored one. A failed read writes nothing. */
export async function rereadProjectConfiguration(
  context: StoreContext,
  siteUrl: string,
  projectKey: string,
): Promise<ConfigurationCapture> {
  const read = await context.reader.readProjectConfiguration(siteUrl, projectKey);
  if (read.kind !== 'configuration') return { kind: 'unavailable', message: read.message };
  const configuration: ProjectConfiguration = {
    workTypes: read.workTypes,
    fetchedAt: context.clock().toISOString(),
  };
  const path = configurationPath(context.root, siteUrl, projectKey);
  await writeProjectConfiguration(context.files, path, configuration);
  return { kind: 'stored', configuration };
}

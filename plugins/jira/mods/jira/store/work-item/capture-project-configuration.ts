import { projectConfiguration } from './project-configuration.js';
import { rereadProjectConfiguration } from './reread-project-configuration.js';
import type { StoreContext } from './store-context.js';
import type { ConfigurationCapture } from './work-item-store.js';

/** Reads the project's configuration from Jira only where none is stored. A failed read writes nothing. */
export async function captureProjectConfiguration(
  context: StoreContext,
  siteUrl: string,
  projectKey: string,
): Promise<ConfigurationCapture> {
  const stored = await projectConfiguration(context, siteUrl, projectKey);
  if (stored !== undefined) return { kind: 'stored', configuration: stored };
  return rereadProjectConfiguration(context, siteUrl, projectKey);
}

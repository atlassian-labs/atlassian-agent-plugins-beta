import { projectKeyOfDirectory, projectsDirectory } from './files/paths.js';
import { storedSiteUrls } from './files/stored-sites.js';
import { isExpired } from './expiry.js';
import { listProject } from './list-project.js';
import type { StoreContext } from './store-context.js';

/** One delete command per project. Sweeps every project before throwing for those that failed. */
export async function removeExpired(context: StoreContext): Promise<number> {
  const now = context.clock();
  let removed = 0;
  const failures: ProjectFailure[] = [];
  for (const project of await storedProjects(context)) {
    try {
      removed += await removeExpiredInProject(context, project, now);
    } catch (error) {
      failures.push({ project, error });
    }
  }
  if (failures.length > 0) throw sweepError(removed, failures);
  return removed;
}

interface StoredProjectKey {
  readonly siteUrl: string;
  readonly projectKey: string;
}

interface ProjectFailure {
  readonly project: StoredProjectKey;
  readonly error: unknown;
}

async function storedProjects(context: StoreContext): Promise<StoredProjectKey[]> {
  const { files, root } = context;
  const siteUrls = await storedSiteUrls(files, root);
  const perSite = await Promise.all(
    siteUrls.map(async (siteUrl) => {
      const names = await files.listDirectories(projectsDirectory(root, siteUrl));
      return names.map((name) => ({ siteUrl, projectKey: projectKeyOfDirectory(name) }));
    }),
  );
  return perSite.flat();
}

async function removeExpiredInProject(
  context: StoreContext,
  { siteUrl, projectKey }: StoredProjectKey,
  now: Date,
): Promise<number> {
  const index = await listProject(context, siteUrl, projectKey);
  const expired = Object.entries(index.entries)
    .filter(([, entry]) => isExpired(entry, now))
    .map(([key]) => ({ siteUrl, key }));
  await context.workItems.remove(expired);
  return expired.length;
}

function sweepError(removed: number, failures: readonly ProjectFailure[]): AggregateError {
  const details = failures.map(({ project, error }) => {
    const message = error instanceof Error ? error.message : String(error);
    return `${project.projectKey} on ${project.siteUrl}: ${message}`;
  });
  return new AggregateError(
    failures.map((failure) => failure.error),
    `Removed ${removed} expired work item(s), but could not sweep ${failures.length} project(s). ${details.join(' ')} Fix the cause and run the sweep again to remove what is left.`,
  );
}

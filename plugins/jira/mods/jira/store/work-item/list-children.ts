import { projectKeyOfDirectory, projectsDirectory } from './files/paths.js';
import { filterIndexEntries } from './filter-index-entries.js';
import { listProject } from './list-project.js';
import type { ProjectIndex } from './model/project-index.js';
import type { WorkItemReference } from './model/work-item-reference.js';
import type { StoreContext } from './store-context.js';

export async function listChildren(
  context: StoreContext,
  parent: WorkItemReference,
): Promise<ProjectIndex['entries']> {
  const { files, root } = context;
  const directories = await files.listDirectories(projectsDirectory(root, parent.siteUrl));
  const indexes = await Promise.all(
    directories.map((directory) =>
      listProject(context, parent.siteUrl, projectKeyOfDirectory(directory)),
    ),
  );
  return Object.fromEntries(
    indexes.flatMap((index) => Object.entries(filterIndexEntries(index.entries, { parent }))),
  );
}

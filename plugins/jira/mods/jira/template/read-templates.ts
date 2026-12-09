import { declaredKind, parseTemplate } from './parse-template';
import { TemplateInvalidError } from './types';
import type { ResolvedTemplate, TemplateKind, TemplateSource } from './types';

/** Where a repository keeps its own templates, below its top level. */
export const TEMPLATES_DIRECTORY = '.jira/templates';

const MAX_TEMPLATE_BYTES = 16 * 1024;

interface HostEntry {
  name: string;
  kind: 'file' | 'dir' | 'other';
  size: number;
}

/** What the template code reaches the session's repository and the plugin's files through. */
export interface TemplateHost {
  fs: {
    read(path: string): Promise<string>;
    write(path: string, text: string): Promise<void>;
    list(path: string): Promise<readonly HostEntry[]>;
    exists(path: string): Promise<boolean>;
  };
  /** The session repository's top level; null outside a git repository. */
  repositoryRoot: string | null;
  /** The folder holding the built-in templates, one folder per kind. */
  builtInDirectory: string;
}

export type TemplateLookup =
  { kind: 'found'; resolved: ResolvedTemplate } | { kind: 'missing'; names: readonly string[] };

/** The templates in force for `kind`: the repository's own where it has any, else the built-ins. */
export async function templatesInForce(
  host: TemplateHost,
  kind: TemplateKind,
): Promise<readonly ResolvedTemplate[]> {
  const own = await repositoryTemplates(host, kind);
  return own.length > 0 ? own : builtInTemplates(host, kind);
}

/**
 * The one template named `name` in force for `kind`. A repository file `<name>.json` that declares
 * `kind` is read alone, so a broken sibling does not block it. Otherwise any sibling of `kind`
 * means the repository's templates are in force and the lookup misses, naming them; none means
 * the built-ins.
 */
export async function findTemplate(
  host: TemplateHost,
  { kind, name }: { kind: TemplateKind; name: string },
): Promise<TemplateLookup> {
  const directory = await repositoryDirectory(host);
  const entries = directory === null ? [] : await jsonEntries(host, directory);
  const own = entries.find((listed) => listed.name === `${name}.json`);
  const resolved =
    own === undefined ? null : await readTemplate(host, own, { source: 'repo', kind });
  if (resolved !== null) return { kind: 'found', resolved };

  const names = await siblingNames(
    host,
    entries.filter((listed) => listed !== own),
    kind,
  );
  if (names.length > 0) return { kind: 'missing', names };
  const builtIns = await builtInTemplates(host, kind);
  const builtIn = builtIns.find(({ template }) => template.name === name);
  if (builtIn !== undefined) return { kind: 'found', resolved: builtIn };
  return { kind: 'missing', names: builtIns.map(({ template }) => template.name) };
}

/** The built-ins of `kind`, sorted by file name. */
export async function builtInTemplates(
  host: TemplateHost,
  kind: TemplateKind,
): Promise<readonly ResolvedTemplate[]> {
  return readDirectory(host, `${host.builtInDirectory}/${kind}`, { source: 'built-in', kind });
}

async function repositoryTemplates(
  host: TemplateHost,
  kind: TemplateKind,
): Promise<readonly ResolvedTemplate[]> {
  const directory = await repositoryDirectory(host);
  if (directory === null) return [];
  return readDirectory(host, directory, { source: 'repo', kind });
}

/** The repository's templates folder; null where the session has no repository or it has no such folder. */
async function repositoryDirectory(host: TemplateHost): Promise<string | null> {
  if (host.repositoryRoot === null) return null;
  const directory = `${host.repositoryRoot}/${TEMPLATES_DIRECTORY}`;
  return (await host.fs.exists(directory)) ? directory : null;
}

/** A `.json` file of a folder. */
interface Listed extends HostEntry {
  file: string;
}

async function jsonEntries(host: TemplateHost, directory: string): Promise<readonly Listed[]> {
  const entries = await host.fs.list(directory);
  return entries
    .filter((entry) => entry.kind === 'file' && entry.name.endsWith('.json'))
    .sort((first, second) => (first.name < second.name ? -1 : 1))
    .map((entry) => ({ ...entry, file: `${directory}/${entry.name}` }));
}

/** Every `.json` file of `directory` that declares `kind`, as a template. */
async function readDirectory(
  host: TemplateHost,
  directory: string,
  options: { source: TemplateSource; kind: TemplateKind },
): Promise<readonly ResolvedTemplate[]> {
  const resolved: ResolvedTemplate[] = [];
  for (const listed of await jsonEntries(host, directory)) {
    const template = await readTemplate(host, listed, options);
    if (template !== null) resolved.push(template);
  }
  return resolved;
}

/** The file as a template; null where it declares another kind. */
async function readTemplate(
  host: TemplateHost,
  listed: Listed,
  { source, kind }: { source: TemplateSource; kind: TemplateKind },
): Promise<ResolvedTemplate | null> {
  const text = await readText(host, listed);
  const declared = declaredKind(text);
  if (declared !== null && declared !== kind) return null;
  const template = parseTemplate(text, listed.file, stemOf(listed));
  return { template, source, text, file: listed.file };
}

/** The names of the files declaring `kind`, read from their `kind` alone; a file whose kind cannot be read is parsed for its error. */
async function siblingNames(
  host: TemplateHost,
  siblings: readonly Listed[],
  kind: TemplateKind,
): Promise<readonly string[]> {
  const names: string[] = [];
  for (const listed of siblings) {
    const text = await readText(host, listed);
    const declared = declaredKind(text);
    if (declared === null) parseTemplate(text, listed.file, stemOf(listed));
    if (declared === kind) names.push(stemOf(listed));
  }
  return names;
}

function stemOf({ name }: Listed): string {
  return name.replace(/\.json$/, '');
}

async function readText(host: TemplateHost, { file, size }: Listed): Promise<string> {
  if (size > MAX_TEMPLATE_BYTES) {
    throw new TemplateInvalidError(
      file,
      'file',
      `The file is ${size} bytes, over the ${MAX_TEMPLATE_BYTES}-byte limit.`,
    );
  }
  try {
    return await host.fs.read(file);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new TemplateInvalidError(file, 'file', `The file cannot be read: ${reason}`);
  }
}

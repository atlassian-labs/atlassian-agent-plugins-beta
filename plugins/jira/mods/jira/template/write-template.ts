import { NAME } from './parse-field';
import { builtInTemplates, TEMPLATES_DIRECTORY, templatesInForce } from './read-templates';
import type { TemplateHost } from './read-templates';
import type { ResolvedTemplate, TemplateKind } from './types';

/** Where a new template's text comes from. */
export type TemplateSourceRequest =
  { kind: 'copy'; from: string } | { kind: 'blank' } | { kind: 'unchosen' };

export interface NewTemplate {
  kind: TemplateKind;
  name: string;
  source: TemplateSourceRequest;
}

export type WriteTemplateResult =
  | { kind: 'written'; file: string; hidden: readonly string[] }
  | { kind: 'source-needed'; candidates: readonly ResolvedTemplate[] }
  | { kind: 'unknown-source'; from: string; names: readonly string[] }
  | { kind: 'taken'; file: string }
  | { kind: 'bad-name' }
  | { kind: 'no-repository' };

const BLANK_WORK_ITEM = `${JSON.stringify(
  { schema: 1, kind: 'work-item', description: 'A custom work-item template.', fields: [] },
  null,
  2,
)}\n`;

/** Writes `<repository>/.jira/templates/<name>.json` as a copy or a blank scaffold; writes nothing where it answers otherwise. */
export async function writeTemplate(
  host: TemplateHost,
  { kind, name, source }: NewTemplate,
): Promise<WriteTemplateResult> {
  if (!NAME.test(name)) return { kind: 'bad-name' };
  if (host.repositoryRoot === null) return { kind: 'no-repository' };
  const inForce = await templatesInForce(host, kind);
  const builtIns = await builtInTemplates(host, kind);
  const copyable = withoutRepeats([...inForce, ...builtIns]);
  if (source.kind === 'unchosen') return { kind: 'source-needed', candidates: copyable };

  let text = BLANK_WORK_ITEM;
  let copiedName: string | undefined;
  if (source.kind === 'copy') {
    const copied = copyable.find((one) => one.template.name === source.from);
    if (copied === undefined) {
      const names = copyable.map((one) => one.template.name);
      return { kind: 'unknown-source', from: source.from, names };
    }
    text = copied.text;
    copiedName = copied.template.name;
  }
  const file = `${host.repositoryRoot}/${TEMPLATES_DIRECTORY}/${name}.json`;
  if (await host.fs.exists(file)) return { kind: 'taken', file };

  await host.fs.write(file, text);
  const hadOwn = inForce.some((one) => one.source === 'repo');
  const hidden = hadOwn ? [] : builtIns.map((one) => one.template.name);
  return { kind: 'written', file, hidden: hidden.filter((each) => each !== copiedName) };
}

/** The first of each name, so a repository's template stands in for a built-in of the same name. */
function withoutRepeats(templates: readonly ResolvedTemplate[]): readonly ResolvedTemplate[] {
  const byName = new Map<string, ResolvedTemplate>();
  for (const one of templates) {
    if (!byName.has(one.template.name)) byName.set(one.template.name, one);
  }
  return [...byName.values()];
}

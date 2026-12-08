import type { EngineInterface } from 'claude-code';

import { templateHost } from '../setup/index';
import { findTemplate, templatesInForce } from '../template/index';
import type { ResolvedTemplate, TemplateKind } from '../template/index';
import { refused, type Refused, type Unavailable } from './outcome';
import { failureOf } from './template-call';

type Picked = { kind: 'picked'; resolved: ResolvedTemplate } | Refused | Unavailable;

interface Naming {
  named: string | undefined;
  /** The tool's input that carries the name, for its refusals to name. */
  input: 'template' | 'name';
  /** The tool's call as it was made, for a failed read of the templates to name. */
  retry: string;
}

/** The template of a kind a call means: the one named, else the only one in force for the kind. */
export async function pickTemplate(
  $: EngineInterface,
  kind: TemplateKind,
  { named, input, retry }: Naming,
): Promise<Picked> {
  try {
    const host = await templateHost($);
    if (named === undefined) return onlyTemplate(kind, input, await templatesInForce(host, kind));
    const name = named.trim();
    const found = await findTemplate(host, { kind, name });
    if (found.kind === 'found') return { kind: 'picked', resolved: found.resolved };
    return refused(
      'not-found',
      `No ${kind} template named "${name}" is in force. The ones that are: ${found.names.join(', ')}.`,
      `Call again with "${input}" as one of those.`,
    );
  } catch (error) {
    return failureOf(error, retry);
  }
}

function onlyTemplate(
  kind: TemplateKind,
  input: Naming['input'],
  inForce: readonly ResolvedTemplate[],
): Picked {
  const [only, ...others] = inForce;
  if (only === undefined) {
    return refused(
      'not-found',
      `No ${kind} template is in force.`,
      'Tell the user. create_template writes one into the repository.',
    );
  }
  if (others.length === 0) return { kind: 'picked', resolved: only };
  const names = inForce.map(({ template }) => template.name).join(', ');
  return refused(
    'invalid',
    `Several ${kind} templates are in force: ${names}.`,
    `Call again with "${input}" as the one that fits; list_templates with "kind" as "${kind}" gives each one's description.`,
  );
}

import type { JiraReader } from '../../store/index';
import type { SpaceLookup } from '../port';

/** The first of the signed-in account's Jira sites that has a space with `key`. */
export async function lookUpSpace(
  reader: Pick<JiraReader, 'readAccessibleSites' | 'readProjectConfiguration'>,
  key: string,
): Promise<SpaceLookup> {
  const sites = await reader.readAccessibleSites();
  if (sites.kind === 'failed') return { kind: 'failed', message: sites.message };
  const answers: string[] = [];
  let failure: string | null = null;
  for (const siteUrl of sites.siteUrls) {
    const read = await reader.readProjectConfiguration(siteUrl, key);
    if (read.kind === 'configuration') return { kind: 'found', site: hostOf(siteUrl) };
    if (read.kind === 'failed') failure ??= `${hostOf(siteUrl)}: ${read.message}`;
    answers.push(`${hostOf(siteUrl)}: ${read.message}`);
  }
  // A site that could not be read may hold the space, so it is not reported missing.
  if (failure !== null) return { kind: 'failed', message: failure };
  return { kind: 'not-found', answers };
}

function hostOf(siteUrl: string): string {
  return new URL(siteUrl).host;
}

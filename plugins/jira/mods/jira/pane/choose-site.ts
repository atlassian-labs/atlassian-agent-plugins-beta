import { atom, read, update } from 'claude-code';
import type { EngineInterface } from 'claude-code';

import { runPaneAction, type ActionOutcome } from '../analytics/index';
import { isSameReference, sessionWorkItemStore, splitKey } from '../store/index';
import { firstLine, messageOf } from '../message';
import type { AskedSite, SiteChoice, SiteChosenFor } from '../types';
import { pickTab } from './actions';
import { tellAgentSiteChosen } from './tell-agent';
import { NO_ITEM } from './shared';
import { showItem } from './show-item';

const itemView = atom({ plugin: 'jira', key: 'item' } as const, NO_ITEM);
const siteChoice = atom({ plugin: 'jira', key: 'siteChoice' } as const, null as SiteChoice | null);

/** No drawing reads it: one drawn while the person types takes the focus ring off the field for a moment. */
const typed = atom({ plugin: 'jira', key: 'siteTyped' } as const, '');

const NO_SITE = 'Enter the site first, such as example.atlassian.net.';

/** Puts the choice of a site on the Item tab: one of the sites offered, or another the user types. Choosing a work item's shows the item there; a project's reads its configuration there, then tells the agent. */
export async function askForSite($: EngineInterface, chosenFor: SiteChosenFor): Promise<void> {
  const projectKey =
    chosenFor.subject === 'project' ? chosenFor.key : splitKey(chosenFor.key).projectKey;
  const offered = await sitesToChooseFrom($, projectKey);
  await update($, typed, () => '');
  await update($, siteChoice, (): SiteChoice => ({
    ...chosenFor,
    ...offered,
    text: '',
    lookup: { kind: 'idle' },
  }));
  await pickTab($, 'item');
}

/** The sites the project is stored on where there are any; otherwise the stored sites, then the account's others. */
async function sitesToChooseFrom(
  $: EngineInterface,
  projectKey: string,
): Promise<Pick<SiteChoice, 'siteUrls' | 'unlistedNotice'>> {
  try {
    const store = await sessionWorkItemStore($);
    const projectSiteUrls = await store.sitesOfProject(projectKey);
    if (projectSiteUrls.length > 0) return { siteUrls: projectSiteUrls, unlistedNotice: null };
    const offered = await store.offeredSites();
    if (offered.kind === 'all') return { siteUrls: offered.siteUrls, unlistedNotice: null };
    return { siteUrls: offered.siteUrls, unlistedNotice: unlistedNotice(offered.message) };
  } catch (error) {
    return {
      siteUrls: [],
      unlistedNotice: `The Jira work item store could not be read to list the sites. Put right what it reports, or enter the site. It reported: ${firstLine(messageOf(error))}`,
    };
  }
}

function unlistedNotice(message: string): string {
  return `The sites of the signed-in account could not be listed. Check the Atlassian connector is connected with /mcp, or enter the site. The listing failed with: ${firstLine(message)}`;
}

export async function chooseOfferedSite($: EngineInterface, siteUrl: string): Promise<void> {
  const asking = await askingFor($, { kind: 'offered', siteUrl });
  if (asking === null) return;
  await runPaneAction($, 'siteChosen', async () => {
    await update($, siteChoice, () => asking);
    await useSite($, asking, siteUrl);
    return chosenOutcome($);
  });
}

/** Failed where the choice is still up, saying why the site would not do. */
async function chosenOutcome($: EngineInterface): Promise<ActionOutcome> {
  return (await read($, siteChoice))?.lookup.kind === 'refused' ? 'failed' : 'done';
}

/** Typing in the field, which the surface draws itself: the choice is drawn again only to take away what the last lookup said. */
export async function setTypedSiteText($: EngineInterface, text: string): Promise<void> {
  await update($, typed, () => text);
  const choice = await read($, siteChoice);
  if (choice === null || choice.lookup.kind === 'idle') return;
  await update($, siteChoice, (cur): SiteChoice | null =>
    cur === null ? cur : { ...cur, text, lookup: { kind: 'idle' } },
  );
}

/** Puts what was typed into the choice's own text, which the field starts from when its view is drawn again after another. */
export async function commitTypedSiteText($: EngineInterface): Promise<void> {
  const text = await read($, typed);
  const choice = await read($, siteChoice);
  if (choice === null || choice.text === text) return;
  await update($, siteChoice, (cur): SiteChoice | null => (cur === null ? cur : { ...cur, text }));
}

export function cancelSiteChoice($: EngineInterface): Promise<void> {
  return runPaneAction($, 'siteChoiceCancelled', async () => {
    await update($, siteChoice, () => null);
  });
}

/** Enter in the field: the choice of the site as the field submitted it. */
export async function chooseSubmittedSite($: EngineInterface, text: string): Promise<void> {
  await update($, typed, () => text);
  await chooseTypedSite($);
}

/** Shows the item on the site typed, however it is spelled; a site that cannot be found stays on the choice with why. */
export async function chooseTypedSite($: EngineInterface): Promise<void> {
  const asking = await askingFor($, { kind: 'typed' });
  if (asking === null) return;
  if (asking.text.trim() === '') {
    await putBack($, asking, NO_SITE);
    return;
  }
  await runPaneAction($, 'siteChosen', async () => {
    await update($, siteChoice, () => asking);
    const found = await findSite($, asking.text);
    if (found.kind === 'resolved') await useSite($, asking, found.siteUrl);
    else await putBack($, asking, found.notice);
    return chosenOutcome($);
  });
}

/** A choice while the site asked for is read. */
type AskingChoice = SiteChoice & { lookup: { kind: 'resolving' } };

/** The choice as it stands while `asked` is read, holding what was typed; null where there is no choice, or a site is already being read. */
async function askingFor($: EngineInterface, asked: AskedSite): Promise<AskingChoice | null> {
  const choice = await read($, siteChoice);
  if (choice === null || choice.lookup.kind === 'resolving') return null;
  return { ...choice, text: await read($, typed), lookup: { kind: 'resolving', asked } };
}

async function useSite($: EngineInterface, choice: AskingChoice, siteUrl: string): Promise<void> {
  if (choice.subject === 'project') {
    await readProjectOnSite($, choice, siteUrl);
    return;
  }
  await showOnSite($, choice, siteUrl);
}

/** Stores the choice's project's configuration on the site and closes the choice; where it cannot be read there, puts the choice back with why. */
async function readProjectOnSite(
  $: EngineInterface,
  choice: AskingChoice & { subject: 'project' },
  siteUrl: string,
): Promise<void> {
  const notice = await refusalOfCapture($, choice.key, siteUrl);
  // A later choice owns the pane by now.
  const current = await read($, siteChoice);
  if (current?.subject !== 'project' || current.key !== choice.key) return;
  if (notice === null) {
    await update($, siteChoice, () => null);
    await tellAgentSiteChosen($, siteChosenMessage(choice.key, siteUrl, choice.nextCall));
    return;
  }
  await putBack($, choice, notice);
}

/** Why the project's configuration could not be stored on the site, or null where it was. */
async function refusalOfCapture(
  $: EngineInterface,
  projectKey: string,
  siteUrl: string,
): Promise<string | null> {
  try {
    const store = await sessionWorkItemStore($);
    const capture = await store.captureProjectConfiguration(siteUrl, projectKey);
    if (capture.kind === 'stored') return null;
    return `${projectKey} could not be read from ${new URL(siteUrl).host}. Check the project is on that site and the Atlassian connector is connected with /mcp, then choose again. The read failed with: ${firstLine(capture.message)}`;
  } catch (error) {
    return `The Jira work item store could not be read to store ${projectKey}'s configuration. Put right what it reports, then choose again. It reported: ${firstLine(messageOf(error))}`;
  }
}

/** Shows the choice's item on the site; where there is nothing of it to show, puts the choice back with why. */
async function showOnSite(
  $: EngineInterface,
  choice: AskingChoice & { subject: 'work-item' },
  siteUrl: string,
): Promise<void> {
  const { key } = choice;
  const answer = await showItem($, { siteUrl, key });
  if (answer.kind === 'found' || (answer.kind === 'unavailable' && answer.stored !== undefined)) {
    if (choice.onChosen.kind === 'tell-agent')
      await tellAgentSiteChosen($, siteChosenMessage(key, siteUrl, choice.onChosen.nextCall));
    return;
  }
  // A later selection owns the pane by now.
  if (!isSameReference((await read($, itemView)).reference, { siteUrl, key })) return;
  const site = new URL(siteUrl).host;
  const notice =
    answer.kind === 'gone'
      ? `${key} is not on ${site}, or the signed-in account may not see it there. Choose another site.`
      : `${key} could not be read from ${site}. Check the Atlassian connector is connected with /mcp, then choose again. The read failed with: ${firstLine(answer.message)}`;
  await putBack($, choice, notice);
}

function siteChosenMessage(key: string, siteUrl: string, nextCall: string): string {
  return `Chosen in the Jira pane: ${key} is on ${new URL(siteUrl).host}. Now ${nextCall}.`;
}

/** Draws the choice again as it was asked, with why the site asked for showed nothing. */
async function putBack($: EngineInterface, asking: AskingChoice, notice: string): Promise<void> {
  await update($, siteChoice, (): SiteChoice => ({
    ...asking,
    lookup: { kind: 'refused', asked: asking.lookup.asked, notice },
  }));
}

type FoundSite = { kind: 'resolved'; siteUrl: string } | { kind: 'refused'; notice: string };

async function findSite($: EngineInterface, spelling: string): Promise<FoundSite> {
  try {
    const site = await (await sessionWorkItemStore($)).resolveSite(spelling);
    if (site.kind === 'resolved') return site;
    return {
      kind: 'refused',
      notice: `The site could not be found. Check its spelling and that the Atlassian connector is connected with /mcp, then try again. The lookup failed with: ${firstLine(site.message)}`,
    };
  } catch (error) {
    return {
      kind: 'refused',
      notice: `The site could not be looked up. Put right what it reports, then try again. It reported: ${firstLine(messageOf(error))}`,
    };
  }
}

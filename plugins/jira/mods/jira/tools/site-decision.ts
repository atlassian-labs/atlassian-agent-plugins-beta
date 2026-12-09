import type { EngineInterface } from 'claude-code';

import { askForSite, openPaneFrom } from '../pane/index';
import type { SiteChosenFor, SiteFollowUp } from '../types';
import { callWithoutChoice } from './named-call';
import type { SiteDecision } from './outcome';

const END_TURN_UNTIL_TOLD =
  'and end your turn: the pane tells you the site they chose and the call to make then';

/** Tells the agent, once the site is chosen, to call the tool again with the inputs of this call. */
export function tellAgentToCall(
  tool: string,
  input: Readonly<Record<string, unknown>>,
): SiteFollowUp {
  return { kind: 'tell-agent', nextCall: callWithoutChoice(tool, input) };
}

/** Has the user choose the subject's site in the Jira pane, which then reads the project there or shows the work item. */
export async function decideSite(
  $: EngineInterface,
  chosenFor: SiteChosenFor,
): Promise<SiteDecision> {
  const { key } = chosenFor;
  await askForSite($, chosenFor);
  await openPaneFrom($, 'tool', { paneTab: 'item' });
  return {
    kind: 'decide',
    code: 'site',
    question: `Which Jira site is ${key} on? Choose it in the Jira pane.`,
    next: `Ask the user to choose the site in the Jira pane, which then ${followUp(chosenFor)}.`,
  };
}

function followUp(chosenFor: SiteChosenFor): string {
  if (chosenFor.subject === 'project')
    return `reads ${chosenFor.key}'s configuration there, ${END_TURN_UNTIL_TOLD}`;
  if (chosenFor.onChosen.kind === 'tell-agent')
    return `shows ${chosenFor.key}, ${END_TURN_UNTIL_TOLD}`;
  return `shows ${chosenFor.key}`;
}

import type { EngineInterface } from 'claude-code';

import { openGuide } from '../pane/index';
import { answerTool, defineTool } from './define-tool';
import type { Outcome } from './outcome';

export const OPEN_GUIDE = defineTool({
  name: 'open_guide',
  description:
    "Opens the Guide in the Jira pane: how to sign in, what each of the pane's tabs does and what to ask Claude that opens it, with a button for each ask, and the plugin's commands. Call it when the user asks what this plugin or skill does, how to use it, or what to ask it. The Atlassian connector's own tools do not open this guide.",
  inputs: {},
});

export function answerOpenGuide(
  $: EngineInterface,
  given: Readonly<Record<string, unknown>>,
): Promise<{ result: string } | { deny: string }> {
  return answerTool($, OPEN_GUIDE, { given, run: () => open($) });
}

async function open($: EngineInterface): Promise<Outcome> {
  if (!(await openGuide($))) {
    return {
      kind: 'unavailable',
      cause: 'dependency',
      message: 'The Jira pane cannot be shown, so the Guide was not opened.',
      steps: [],
      next: 'Ask the user to make room for the Jira pane, such as by widening the terminal, then call open_guide again.',
    };
  }
  return {
    kind: 'done',
    summary: 'The Guide is open in the Jira pane.',
    facts: {},
    items: [],
    steps: [],
    caveats: [],
    next: 'Tell the user the Guide is open in the Jira pane. Do not repeat or summarise it.',
  };
}

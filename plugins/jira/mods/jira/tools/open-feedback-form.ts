import type { EngineInterface } from 'claude-code';

import { FEEDBACK_TYPES, openFeedbackForm } from '../pane/index';
import { answerTool, defineTool } from './define-tool';
import { refused, type Outcome } from './outcome';

const TYPE_NAMES = FEEDBACK_TYPES.join(', ');

export const OPEN_FEEDBACK_FORM = defineTool({
  name: 'open_feedback_form',
  description:
    "Opens the feedback form in the Jira pane, where the user sends feedback about this plugin to Atlassian. It cannot send the feedback: only the user does, by pressing Send feedback in the form. Call it when the user asks to send feedback, a bug report, a suggestion or a question about this plugin. Pass `text` and `type` only where the user gave the feedback or asked you to write it as their feedback. A complaint or a failure in the session is neither: where the user then asks for the form, call it with no inputs, and the form opens unchanged. The Atlassian connector's own tools do not send this feedback.",
  inputs: {},
  optionalInputs: {
    text: 'The feedback to put in the form: its first line is the summary. For a bug, say what was done, what happened and what the user expected, naming the tool or command that failed. Leave out the session transcript, prompts, file contents, work item content, repository names and paths. The form keeps the text it holds where left out.',
    type: `The kind of feedback, one of: ${TYPE_NAMES}. The form keeps the type it holds where left out; it starts on comment.`,
  },
});

export function answerOpenFeedbackForm(
  $: EngineInterface,
  given: Readonly<Record<string, unknown>>,
): Promise<{ result: string } | { deny: string }> {
  return answerTool($, OPEN_FEEDBACK_FORM, { given, run: (input) => openForm($, input) });
}

async function openForm(
  $: EngineInterface,
  { text, type: typeName }: { text?: string; type?: string },
): Promise<Outcome> {
  const type = FEEDBACK_TYPES.find((candidate) => candidate === typeName?.trim());
  if (typeName !== undefined && type === undefined) {
    return refused(
      'invalid',
      `"type" was "${typeName}", not one of: ${TYPE_NAMES}. The form was not opened.`,
      'Call it again with "type" as one of those, or without it to keep the type the form holds.',
    );
  }
  await openFeedbackForm($, { text, type, source: 'tool' });
  return {
    kind: 'done',
    summary: 'The feedback form is open in the Jira pane. Nothing was sent.',
    facts: {},
    items: [],
    steps: [],
    caveats: [],
    next: 'Tell the user the form is open and that they send it by pressing Send feedback there, after changing anything they want to.',
  };
}

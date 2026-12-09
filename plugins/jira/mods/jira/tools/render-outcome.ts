import { renderSteps } from '../publish/index';
import type { Decide, ListedItem, Outcome } from './outcome';

const FENCE = '```';
const ASK_USER = 'Only the user may answer this: never answer it from what you know or infer.';

/** The text the model reads for an outcome: a header line, the facts, the items, the steps, the caveats or the options, then what to do next. */
export function renderOutcome(outcome: Outcome): string {
  if (outcome.kind === 'decide') return renderDecision(outcome);
  if (outcome.kind !== 'done') {
    return [outcome.message, ...renderSteps(outcome.steps), `Next: ${outcome.next}`].join('\n');
  }
  const facts = Object.entries(outcome.facts).map(([name, value]) => `${name}: ${value}`);
  const caveats = outcome.caveats.map((caveat) => `- ${caveat.code}: ${caveat.message}`);
  return [
    outcome.summary,
    ...facts,
    ...(outcome.shown === undefined ? [] : [FENCE, outcome.shown, FENCE]),
    ...renderItems(outcome.items),
    ...renderSteps(outcome.steps),
    ...(caveats.length === 0 ? [] : ['Caveats:', ...caveats]),
    ...(outcome.next === undefined ? [] : [`Next: ${outcome.next}`]),
  ].join('\n');
}

/** An outcome as a command's reply to the person who ran it. */
export function outcomeReply(outcome: Outcome): string {
  if (outcome.kind === 'decide') return outcome.question;
  if (outcome.kind !== 'done') return `${outcome.message} ${outcome.next}`;
  return [outcome.summary, ...outcome.caveats.map((caveat) => caveat.message)].join(' ');
}

function renderDecision(decision: Decide): string {
  if (decision.code === 'site') return `${decision.question}\nNext: ${decision.next}`;
  const options = decision.options.map(
    (option) => `- ${option.label}: ${option.detail} choice: ${option.choice}`,
  );
  const facts = Object.entries(decision.facts).map(([name, value]) => `${name}: ${value}`);
  return [
    decision.question,
    ...(decision.askUser ? [ASK_USER] : []),
    ...facts,
    ...(decision.shown === null ? [] : [FENCE, decision.shown, FENCE]),
    'Options:',
    ...options,
    `Next: ${decision.next}`,
  ].join('\n');
}

/** Each item on one line, its facts after its summary. */
function renderItems(items: readonly ListedItem[]): string[] {
  if (items.length === 0) return [];
  const lines = items.map(({ key, summary, facts }) =>
    [
      `- ${key}: ${summary}`,
      ...Object.entries(facts).map(([name, value]) => `${name}: ${value}`),
    ].join(' | '),
  );
  return ['Items:', ...lines];
}

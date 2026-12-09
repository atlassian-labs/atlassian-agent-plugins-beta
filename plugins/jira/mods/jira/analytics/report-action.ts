import type { EngineInterface } from 'claude-code';

import type { ActionOutcome, PaneAction } from './analytics-event';
import { reportAnalytics } from './report-analytics';

/** Runs what a press in the pane does and reports the press with how it went: done unless `run` answers `'failed'` or throws. */
export async function runPaneAction(
  $: EngineInterface,
  action: PaneAction,
  run: () => Promise<ActionOutcome | void>,
): Promise<void> {
  const startedAt = performance.now();
  let outcome: ActionOutcome = 'failed';
  try {
    outcome = (await run()) ?? 'done';
  } finally {
    const durationMs = Math.round(performance.now() - startedAt);
    reportAnalytics($, { kind: 'result-actioned', action, outcome, durationMs });
  }
}

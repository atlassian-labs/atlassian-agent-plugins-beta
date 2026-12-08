import type { EngineInterface } from 'claude-code';

import { messageOf } from '../message';
import { reportAnalytics } from './report-analytics';
import { noteBranch } from './session-trigger';

/** The session whose start was last reported, kept so a session started again is reported once. */
const STARTED_SESSION_KEY = 'analyticsStartedSession';

/** Reports the session's start, once a session. Not waited on and never failing, as every report. */
export function reportSessionStart($: EngineInterface, cwd: string): void {
  void reportOnce($, cwd).catch((error: unknown) => {
    $.ui.log(`Jira: analytics could not report the session's start. ${messageOf(error)}`, {
      to: 'debug',
    });
  });
}

async function reportOnce($: EngineInterface, cwd: string): Promise<void> {
  const sessionId = await $.session.id();
  if ((await $.store.get(STARTED_SESSION_KEY)) === sessionId) return;
  await $.store.set(STARTED_SESSION_KEY, sessionId);
  const startedAt = Date.now();
  noteBranch((await $.vcs.detect({ path: cwd }))?.branch ?? null);
  reportAnalytics($, { kind: 'session-started', startedAt });
}

import type { EngineInterface } from 'claude-code';

import { messageOf } from '../../../message';
import { sessionJiraReader } from '../../work-item/engine/session-jira-reader';
import { sessionStoreRoot } from '../../work-item/engine/session-store-root';
import { createHostStoreFiles } from '../../work-item/files/host-store-files.js';
import { type AccountRead, evaluateGate, type GateRead } from '../evaluate-gate.js';
import type { GateEvaluation } from '../gate-evaluation.js';
import { gateRequest } from '../gate-request.js';
import { parseGateResponse } from '../parse-gate-values.js';

const READ_TIMEOUT_MS = 1_000;

/** Off wherever the flag service did not assign the gate to the signed-in account. Rejects where the store has no directory. */
export async function sessionFeatureGate(
  $: EngineInterface,
  name: string,
): Promise<GateEvaluation> {
  return evaluateGate(
    {
      files: createHostStoreFiles($),
      clock: () => new Date(),
      snapshotPath: `${await sessionStoreRoot($)}/feature-gates.json`,
      readAccount: () => readAccount($),
      readGates: (accountId) => readGates($, accountId),
      report: (message, error) =>
        $.ui.log(`Jira: ${message}${error === undefined ? '' : ` ${messageOf(error)}`}`, {
          to: 'debug',
        }),
    },
    name,
  );
}

async function readAccount($: EngineInterface): Promise<AccountRead> {
  try {
    return { kind: 'read', accountId: await sessionJiraReader($).currentAccountId() };
  } catch (error) {
    return { kind: 'failed', message: messageOf(error) };
  }
}

async function readGates($: EngineInterface, accountId: string): Promise<GateRead> {
  const { url, init } = gateRequest(accountId);
  const host = new URL(url).host;
  const expiry = new AbortController();
  try {
    const response = await Promise.race([
      $.http.fetch(url, init),
      $.clock.sleep(READ_TIMEOUT_MS, { signal: expiry.signal }).catch((error: unknown) => {
        // A wait stopped because the service answered rejects, and answers nothing.
        if (!expiry.signal.aborted) throw error;
      }),
    ]).finally(() => expiry.abort());
    if (response === undefined) {
      return {
        kind: 'failed',
        message: `${host} did not answer within ${READ_TIMEOUT_MS / 1000} second.`,
      };
    }
    if (!response.ok) {
      return { kind: 'failed', message: `${host} answered HTTP ${response.status}.` };
    }
    const values = parseGateResponse(response.text);
    if (values === undefined) {
      return {
        kind: 'failed',
        message: `the answer from ${host} held no gates that could be read.`,
      };
    }
    return { kind: 'read', values };
  } catch (error) {
    return { kind: 'failed', message: `the request to ${host} failed. ${messageOf(error)}` };
  }
}

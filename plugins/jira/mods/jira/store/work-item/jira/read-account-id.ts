import type { Connector } from './connector.js';
import { failedFrom, readRecord, readString } from './parse-fields.js';

export type AccountRead =
  { kind: 'account'; accountId: string } | { kind: 'failed'; message: string };

/** The signed-in account's id, read from the connector on each call. */
export async function readAccountId(connector: Connector): Promise<AccountRead> {
  const answer = await connector.call('atlassianUserInfo', {});
  if (answer.kind !== 'answer') return { kind: 'failed', message: answer.message };
  try {
    const data = readRecord(readRecord(answer.value, 'answer').data, 'data');
    return { kind: 'account', accountId: readString(data.accountId, 'data.accountId') };
  } catch (error) {
    return failedFrom(error);
  }
}

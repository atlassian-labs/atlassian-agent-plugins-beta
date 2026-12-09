import type { EngineInterface } from 'claude-code';

import { messageOf } from '../message';
import { sessionJiraReader, type JiraReader } from '../store/index';
import { analyticsUser, type AnalyticsUser } from './analytics-user';
import { readPluginVersion } from './plugin-version';

/** What every event of the session carries: who it is sent as, the cloud id of each Jira site the account reaches by the site's URL, and where the plugin runs. */
export interface SessionIdentity {
  user: AnalyticsUser;
  cloudIds: Readonly<Record<string, string>>;
  platform: string;
  pluginVersion: string;
}

/** The platform name sent for each of the engine's. */
const PLATFORMS: Readonly<Record<string, string>> = {
  macos: 'mac',
  windows: 'windows',
  linux: 'linux',
  wsl: 'linux',
};

let identity: Promise<SessionIdentity> | undefined;

/** Read through the connector once a session; read again by the next event where the account could not be read. */
export async function sessionIdentity($: EngineInterface): Promise<SessionIdentity> {
  identity ??= readIdentity($);
  const read = await identity;
  if (read.user.kind === 'unknown') identity = undefined;
  return read;
}

async function readIdentity($: EngineInterface): Promise<SessionIdentity> {
  const reader = sessionJiraReader($);
  const sites = await reader.readAccessibleSites();
  if (sites.kind === 'failed') {
    $.ui.log(`Jira: analytics could not read the Jira sites' cloud ids. ${sites.message}`, {
      to: 'debug',
    });
  }
  return {
    user: await readUser($, reader),
    cloudIds: sites.kind === 'sites' ? sites.cloudIds : {},
    platform: PLATFORMS[(await $.session.info()).platform ?? ''] ?? 'unknown',
    pluginVersion: await readPluginVersion($),
  };
}

/** An account whose email Jira does not give is external; one that cannot be read at all is unknown. */
async function readUser(
  $: EngineInterface,
  reader: Pick<JiraReader, 'readSignedInPerson' | 'currentAccountId'>,
): Promise<AnalyticsUser> {
  const person = await reader.readSignedInPerson();
  if (person.kind === 'person') {
    return analyticsUser(person.person.accountId, person.person.emailAddress);
  }
  try {
    return await analyticsUser(await reader.currentAccountId(), undefined);
  } catch (error) {
    $.ui.log(
      `Jira: analytics could not read the signed-in account, so its events name the session alone. ${messageOf(error)}`,
      { to: 'debug' },
    );
    return { kind: 'unknown' };
  }
}

/** The cloud id of `siteUrl`, or of the first Jira site the account reaches where the event names none. */
export function tenantOf(
  { cloudIds }: SessionIdentity,
  siteUrl: string | undefined,
): string | undefined {
  return siteUrl === undefined ? Object.values(cloudIds)[0] : cloudIds[siteUrl];
}

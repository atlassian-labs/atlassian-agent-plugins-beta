import type { EngineInterface } from 'claude-code';

import { messageOf } from '../message';
import type { AnalyticsEvent } from './analytics-event';
import { sessionIdentity, tenantOf } from './session-identity';
import { sessionTrigger } from './session-trigger';
import { trackRequest } from './track-request';

/** Sends the event unless `DO_NOT_TRACK` is `1`; never awaited, never throws. `siteUrl` is the Jira site the event is about. */
export function reportAnalytics($: EngineInterface, event: AnalyticsEvent, siteUrl?: string): void {
  const occurredAt = new Date();
  void send($, event, { occurredAt, siteUrl }).catch((error: unknown) => {
    $.ui.log(`Jira: analytics could not send ${event.kind}. ${messageOf(error)}`, { to: 'debug' });
  });
}

async function send(
  $: EngineInterface,
  event: AnalyticsEvent,
  { occurredAt, siteUrl }: { occurredAt: Date; siteUrl: string | undefined },
): Promise<void> {
  if ((await $.env.get('DO_NOT_TRACK')) === '1') return;
  const identity = await sessionIdentity($);
  const { url, init, eventName, attributes } = trackRequest(event, {
    sessionId: await $.session.id(),
    instrumentationId: crypto.randomUUID(),
    occurredAt,
    user: identity.user,
    tenantId: tenantOf(identity, siteUrl),
    platform: identity.platform,
    pluginVersion: identity.pluginVersion,
    sessionTrigger: sessionTrigger(),
  });
  const response = await $.http.fetch(url, init);
  const sent = response.ok ? 'sent' : `not sent, HTTP ${response.status}`;
  $.ui.log(`Jira: analytics ${eventName} ${sent}: ${JSON.stringify(attributes)}`, { to: 'debug' });
}

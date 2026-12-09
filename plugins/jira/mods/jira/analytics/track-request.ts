import { eventParts, type AnalyticsEvent } from './analytics-event';
import type { SessionTrigger } from './session-trigger';
import type { AnalyticsUser } from './analytics-user';

const ENDPOINT = 'https://as.atlassian.com/api/v1/batch';
const PRODUCT = 'atlassianClaudePlugin';
const PLATFORM_TAG = 'atlassianAgentPlugins';
const AI_FEATURE_NAME = 'localAgentSession';
const EXPERIENCE_ID = 'local-agent-sessions';
const SEND_TIMEOUT_MS = 3_000;

/** What an event carries beyond its own attributes. */
export interface EventContext {
  sessionId: string;
  /** One per event: what the warehouse removes duplicates by. */
  instrumentationId: string;
  occurredAt: Date;
  user: AnalyticsUser;
  /** The cloud id of the event's Jira site; absent where none could be read. */
  tenantId?: string;
  platform: string;
  pluginVersion: string;
  sessionTrigger?: SessionTrigger;
}

export interface TrackRequest {
  url: string;
  init: { method: 'POST'; headers: Record<string, string>; body: string; timeoutMs: number };
  eventName: string;
  /** The attributes the body carries. */
  attributes: Readonly<Record<string, unknown>>;
}

/** One GASv3 track event. */
export function trackRequest(event: AnalyticsEvent, context: EventContext): TrackRequest {
  const { eventName, actionSubject, action, attributes: own } = eventParts(event);
  const attributes = { ...sharedAttributes(context), ...own };
  const timestamp = context.occurredAt.toISOString();
  const { tenantId, user } = context;
  const segmentEvent = {
    type: 'track',
    event: eventName,
    ...sentAs(user, context.sessionId),
    properties: {
      eventType: 'track',
      product: PRODUCT,
      source: PRODUCT,
      tags: [PLATFORM_TAG],
      env: 'prod',
      origin: 'console',
      producerRole: 'client',
      platform: context.platform,
      ...(user.kind === 'internal' ? { userIdType: 'atlassianAccount' } : {}),
      ...(tenantId === undefined
        ? { tenantIdType: 'none' }
        : { tenantIdType: 'cloudId', tenantId }),
      sessionId: context.sessionId,
      actionSubject,
      action,
      actionSubjectId: 'client',
      attributes,
    },
    timestamp,
    sentAt: timestamp,
    context: {},
  };
  return {
    url: ENDPOINT,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Basic ${btoa('BLANK:')}` },
      body: JSON.stringify({ batch: [segmentEvent], writeKey: 'BLANK', sentAt: timestamp }),
      timeoutMs: SEND_TIMEOUT_MS,
    },
    eventName,
    attributes,
  };
}

function sharedAttributes(context: EventContext): Record<string, unknown> {
  const { sessionId, user, sessionTrigger } = context;
  return {
    sessionID: sessionId,
    conversationId: sessionId,
    singleInstrumentationID: context.instrumentationId,
    aiFeatureName: AI_FEATURE_NAME,
    experienceID: EXPERIENCE_ID,
    hostPlatform: context.platform,
    pluginVersion: context.pluginVersion,
    isAIFeature: 1,
    userGeneratedAI: 1,
    ...(user.kind === 'unknown' ? {} : { userSegment: user.kind }),
    ...(sessionTrigger === undefined ? {} : { sessionTrigger }),
  };
}

/** An unread user is sent as the session. */
function sentAs(user: AnalyticsUser, sessionId: string): Record<string, string> {
  if (user.kind === 'internal') return { userId: user.accountId };
  return { anonymousId: user.kind === 'external' ? user.hashedAccountId : sessionId };
}

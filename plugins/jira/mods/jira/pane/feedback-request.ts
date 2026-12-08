import type { SignedInPerson } from '../store/index';
import type { FeedbackForm, FeedbackType } from '../types';

/** The collector's embeddable widget, which takes a POST with no sign-in, and its `Feedback` request type. */
const WIDGET_KEY = '17fb52de-55ae-4db6-b828-8b1c3a864fb5';
const REQUEST_TYPE_ID = '687';
const FEEDBACK_URL = `https://jsd-widget.atlassian.com/api/embeddable/${WIDGET_KEY}/request?requestTypeId=${REQUEST_TYPE_ID}`;

/** The value the collector routes the plugin's tickets by. */
const EXPERIENCE = 'jira-ai-agent-plugin';
const CODING_HOST = 'claude-code';

/** The reporter of a ticket whose sender did not agree to be contacted. */
const NO_CONTACT_EMAIL = 'do-not-reply@atlassian.com';
const NO_CONTACT_NAME = 'unknown';

/** The first line of the feedback is cut to this for the ticket's summary. */
const SUMMARY_LENGTH = 100;
const DESCRIPTION_LENGTH = 10_000;

const FIELD_IDS = {
  type: 'customfield_10042',
  canContact: 'customfield_10043',
  canResearch: 'customfield_10044',
  reporterName: 'customfield_10045',
  context: 'customfield_10047',
} as const;

/** The collector's option for each feedback type, in the order the form offers them. */
const TYPE_OPTION_IDS: Record<FeedbackType, string> = {
  bug: '10105',
  comment: '10106',
  suggestion: '10107',
  question: '10108',
};
// `Object.keys` answers `string[]`; these are the keys of a record that must hold every type.
export const FEEDBACK_TYPES = Object.keys(TYPE_OPTION_IDS) as readonly FeedbackType[];
const CAN_CONTACT_OPTION_IDS = { yes: '10109', no: '10111' } as const;
const NO_RESEARCH_OPTION_ID = '10112';

interface FeedbackContext {
  pluginVersion: string;
  platform: string;
}

interface FeedbackRequest {
  url: string;
  body: { fields: { id: string; value: unknown }[] };
}

/** The request a send makes. `contact` is the sender where they agreed to be contacted, else null: the ticket then names nobody. */
export function feedbackRequest(
  form: Pick<FeedbackForm, 'text' | 'type' | 'sentiment'>,
  contact: SignedInPerson | null,
  { pluginVersion, platform }: FeedbackContext,
): FeedbackRequest {
  const text = form.text.trim();
  const firstLine = (text.split('\n')[0] ?? '').trim();
  const context = [
    `ai-experience: ${EXPERIENCE}`,
    `product: ${EXPERIENCE}`,
    ...(form.sentiment === null ? [] : [`sentiment: ${form.sentiment}`]),
    `coding-host: ${CODING_HOST}`,
    `plugin-version: ${pluginVersion}`,
    `os: ${platform}`,
    ...(contact === null ? [] : [`atlassian-account-id: ${contact.accountId}`]),
  ];
  return {
    url: FEEDBACK_URL,
    body: {
      fields: [
        { id: 'summary', value: cut(firstLine, SUMMARY_LENGTH).replace(/\s+/gu, ' ').trim() },
        { id: 'description', value: cut(text, DESCRIPTION_LENGTH) },
        { id: FIELD_IDS.type, value: { id: TYPE_OPTION_IDS[form.type] } },
        {
          id: FIELD_IDS.canContact,
          value: [{ id: CAN_CONTACT_OPTION_IDS[contact === null ? 'no' : 'yes'] }],
        },
        { id: FIELD_IDS.canResearch, value: [{ id: NO_RESEARCH_OPTION_ID }] },
        { id: FIELD_IDS.reporterName, value: contact?.displayName ?? NO_CONTACT_NAME },
        { id: FIELD_IDS.context, value: context.join('\n') },
        { id: 'email', value: contact?.emailAddress ?? NO_CONTACT_EMAIL },
      ],
    },
  };
}

/** Cut by code point, so no character is split. */
function cut(text: string, length: number): string {
  return [...text].slice(0, length).join('');
}

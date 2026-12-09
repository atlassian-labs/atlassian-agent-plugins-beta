import type { EngineInterface } from 'claude-code';

/** One store key per setting, kept across sessions. */
export const REVIEW_SETTING_KEYS = {
  reviewPullRequest: 'reviewPullRequest',
  reviewComment: 'reviewComment',
} as const;

/** What a setting reads as where the store holds nothing, or not a boolean. */
export const REVIEW_SETTING_DEFAULTS = {
  reviewPullRequest: true,
  reviewComment: true,
} as const;

/** Whether a pull request description, and a work summary, waits on the user's review before it is published. */
export async function loadReviewSettings($: EngineInterface) {
  const stored = async (name: keyof typeof REVIEW_SETTING_KEYS): Promise<boolean> => {
    const value = await $.store.get(REVIEW_SETTING_KEYS[name]);
    return typeof value === 'boolean' ? value : REVIEW_SETTING_DEFAULTS[name];
  };
  return {
    reviewPullRequest: await stored('reviewPullRequest'),
    reviewComment: await stored('reviewComment'),
  };
}

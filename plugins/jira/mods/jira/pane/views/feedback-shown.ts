import type { FeedbackForm, FeedbackType } from '../../types';

/** The line under the view's title, on every surface. */
export const FEEDBACK_HELP = 'Tell Atlassian how this plugin is working for you.';

export const TEXT_PLACEHOLDER = 'What works, what is broken, what is missing';

export const CONTACT_LABEL = 'Atlassian may contact me about this';

/** One thumb of the rating. */
export type Thumb = {
  sentiment: NonNullable<FeedbackForm['sentiment']>;
  /** The key that presses it on the terminal. */
  hotkey: string;
  label: string;
  isPicked: boolean;
  onPress: () => void;
};

/** What the Feedback view draws, on every surface. */
export type FeedbackShown = {
  form: FeedbackForm;
  /** The rating, in the order drawn. */
  thumbs: readonly Thumb[];
  /** The Send button: its name, or that a send is in flight, and its press. */
  send: { label: string; onPress: () => void };
  onPickType: (type: FeedbackType) => void;
  onInput: (text: string) => void;
  /** Enter in the text field, with the field's text. */
  onEnter: (text: string) => void;
  onToggleContact: () => void;
};

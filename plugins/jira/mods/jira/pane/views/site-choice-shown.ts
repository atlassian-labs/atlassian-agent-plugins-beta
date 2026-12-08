import type { SiteChoice } from '../../types';

/** What the choice says of a work item and of a project, on every surface. */
export const SITE_WORDING = {
  'work-item': {
    unstored: 'Its project is not stored on one site.',
    button: 'Show on this site',
    busy: 'Finding it…',
  },
  project: {
    unstored: 'It is not stored on one site.',
    button: 'Use this site',
    busy: 'Reading the project…',
  },
} as const;

/** The question the view opens with, on every surface. */
export function siteQuestion({ key }: SiteChoice): string {
  return `Which Jira site is ${key} on?`;
}

/** The line under the question, on every surface: what to do, by whether any site is offered. */
export function siteHelp({ subject, siteUrls }: SiteChoice): string {
  if (siteUrls.length === 0) return 'No Jira site is known. Enter the site.';
  return `${SITE_WORDING[subject].unstored} Choose a site, or enter another.`;
}

/** What the site choice draws, on every surface. */
export type SiteChoiceShown = {
  choice: SiteChoice;
  onPressSite: (siteUrl: string) => void;
  onInput: (text: string) => void;
  /** Enter in the field, with the field's text. */
  onEnter: (text: string) => void;
  /** The press of the button that asks for the site typed. */
  onPressTyped: () => void;
  onCancel: () => void;
};

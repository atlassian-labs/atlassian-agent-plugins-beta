import type { User } from './user.js';

/** The signed-in account, with the email address Jira lets it see of itself. */
export interface SignedInPerson extends User {
  emailAddress: string;
}

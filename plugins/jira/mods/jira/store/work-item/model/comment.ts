import type { RichText } from './rich-text.js';
import type { User } from './user.js';

/** A comment as read from Jira. Never stored. */
export interface Comment {
  id: string;
  /** The comment this one replies to. */
  parentId?: string;
  author?: User;
  body: RichText;
  createdAt: string;
  updatedAt: string;
}

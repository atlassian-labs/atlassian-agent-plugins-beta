import type { User } from './user.js';

export interface Attachment {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  author?: User;
  createdAt: string;
}

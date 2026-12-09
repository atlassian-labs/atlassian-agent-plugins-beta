import { type RichText } from '../store/index';

/** The body as the pane draws it: its markdown, less the tags Jira wraps a mention, an emoji or a date in. */
export function markdownOf(body: RichText): string {
  return body.text.replace(/<\/?custom\b[^>]*>/g, '').trim();
}

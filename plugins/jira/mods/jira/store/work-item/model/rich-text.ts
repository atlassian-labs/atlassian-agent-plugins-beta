/** Jira chooses HTML per body where markdown cannot express its content. */
export interface RichText {
  format: 'markdown' | 'html';
  text: string;
}

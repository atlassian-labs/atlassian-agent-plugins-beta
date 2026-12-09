/** A Jira project key, as a regular expression source. */
export const PROJECT_KEY_PATTERN = '[A-Z][A-Z0-9_]*';

/** A whole text that is a Jira project key, such as PROJ. */
export const PROJECT_KEY = new RegExp(`^${PROJECT_KEY_PATTERN}$`);

export const WORK_ITEM_KEY = new RegExp(`^${PROJECT_KEY_PATTERN}-\\d+$`, 'i');

/** Splits at the last "-": PROJ-123 is project PROJ, number 123. */
export function splitKey(key: string): { projectKey: string; number: string } {
  const separator = key.lastIndexOf('-');
  if (separator <= 0) {
    throw new Error(`"${key}" is not a work item key. Pass a key such as PROJ-123.`);
  }
  return { projectKey: key.slice(0, separator), number: key.slice(separator + 1) };
}

import type { EngineInterface } from 'claude-code';

const STORE_DIRECTORY = '.jira/jira-workflows';

const NO_HOME =
  'The Jira store has no directory: neither HOME nor USERPROFILE is set. Set one and start a new session.';

/** The directory everything the mod stores is under. */
export async function sessionStoreRoot($: EngineInterface): Promise<string> {
  const home = (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE'));
  if (home === undefined || home === '') throw new Error(NO_HOME);
  return `${home}/${STORE_DIRECTORY}`;
}

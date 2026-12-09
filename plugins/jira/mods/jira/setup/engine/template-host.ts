import type { EngineInterface } from 'claude-code';

import type { TemplateHost } from '../../template/index';
import { sessionWorkingCopy } from './session-working-copy';

/** The session's working copy and the plugin's built-in templates, as the template code reaches them. */
export async function templateHost($: EngineInterface): Promise<TemplateHost> {
  const workingCopy = await sessionWorkingCopy($);
  return {
    fs: {
      read: (path) => $.fs.read(path),
      write: (path, text) => $.fs.write(path, text),
      list: (path) => $.fs.list(path),
      exists: (path) => $.fs.exists(path),
    },
    repositoryRoot: workingCopy?.root ?? null,
    builtInDirectory: `${$.plugin.root}/templates`,
  };
}

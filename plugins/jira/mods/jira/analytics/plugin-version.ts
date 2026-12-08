import type { EngineInterface } from 'claude-code';

import { messageOf } from '../message';
import { isRecord } from '../store/index';

const UNKNOWN = 'unknown';

/** The version in the plugin's manifest, or `unknown`, with a debug line, where it cannot be read. */
export async function readPluginVersion($: EngineInterface): Promise<string> {
  const path = `${$.plugin.root}/.claude-plugin/plugin.json`;
  try {
    const manifest: unknown = JSON.parse(await $.fs.read(path));
    if (isRecord(manifest) && typeof manifest.version === 'string') return manifest.version;
    $.ui.log(`Jira: ${path} holds no version, so the plugin reports version ${UNKNOWN}.`, {
      to: 'debug',
    });
  } catch (error) {
    $.ui.log(
      `Jira: ${path} could not be read, so the plugin reports version ${UNKNOWN}. The read failed with: ${messageOf(error)}`,
      { to: 'debug' },
    );
  }
  return UNKNOWN;
}

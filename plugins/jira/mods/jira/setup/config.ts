import { isRecord, PROJECT_KEY } from '../store/index';
import type { DefaultSpace } from './agents-md';

export const CONFIG_FILE = '.jira/config.json';

const INDENT = 2;

type Settings = Readonly<Record<string, unknown>>;

/** What `.jira/config.json` holds: no file, its settings and the default space they name, or text that is no JSON object. */
export type ConfigScan =
  | { readonly kind: 'absent' }
  | { readonly kind: 'present'; readonly settings: Settings; readonly space: DefaultSpace | null }
  | { readonly kind: 'malformed' };

export function scanConfig(text: string | null): ConfigScan {
  if (text === null) return { kind: 'absent' };
  const settings = parseObject(text);
  if (settings === null) return { kind: 'malformed' };
  return { kind: 'present', settings, space: spaceOf(settings) };
}

/** The settings `scan` read with `site` and `space` set, as the file's text; `scan` must not be malformed. */
export function withConfigSpace(scan: ConfigScan, space: DefaultSpace): string {
  const settings = scan.kind === 'present' ? scan.settings : {};
  return `${JSON.stringify({ ...settings, site: space.site, space: space.key }, null, INDENT)}\n`;
}

/** `null` for text that does not parse as a JSON object: the scan reports it as malformed. */
function parseObject(text: string): Settings | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function spaceOf(settings: Settings): DefaultSpace | null {
  const { site, space } = settings;
  if (typeof site !== 'string' || typeof space !== 'string' || !PROJECT_KEY.test(space))
    return null;
  return { key: space, site };
}

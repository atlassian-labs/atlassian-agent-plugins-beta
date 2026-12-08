import { PROJECT_KEY_PATTERN } from '../store/index';
import { AGENTS_FILE, scanBlock, type BlockScan, type DefaultSpace } from './agents-md';
import { CONFIG_FILE, scanConfig, type ConfigScan } from './config';
import type { GitRun, SetupPort } from './port';

const KEY_IN_TEXT = new RegExp(`\\b(${PROJECT_KEY_PATTERN})-\\d+\\b`, 'g');
const RECENT_COMMITS = '50';
/** How much a key in a branch name counts against one in a commit subject. */
const BRANCH_WEIGHT = 3;
const SUBJECT_WEIGHT = 1;
const MIN_KEY_LENGTH = 2;

interface WeightedKey {
  readonly key: string;
  readonly weight: number;
}

/** What the repository's files and history say, read fresh on every call. */
export interface Repository {
  readonly root: string;
  /** The top-level directory's own name. */
  readonly name: string;
  readonly agentsText: string | null;
  readonly block: BlockScan;
  readonly config: ConfigScan;
  /** The default space `config` names, or `null` where it names none. */
  readonly configSpace: DefaultSpace | null;
  /** The space key its branch names and recent commit subjects name most, or `null` where none do. */
  readonly detectedSpace: string | null;
}

/** The setup facts of the repository holding the session's directory, or `null` outside a git tree. */
export async function readRepository(port: SetupPort): Promise<Repository | null> {
  const root = await port.repositoryRoot();
  if (root === null) return null;
  const agentsText = await port.readText(`${root}/${AGENTS_FILE}`);
  const config = scanConfig(await port.readText(`${root}/${CONFIG_FILE}`));
  return {
    root,
    name: root.split('/').at(-1) ?? root,
    agentsText,
    block: scanBlock(agentsText),
    config,
    configSpace: config.kind === 'present' ? config.space : null,
    detectedSpace: await detectSpace(port),
  };
}

async function detectSpace(port: SetupPort): Promise<string | null> {
  const branches = await port.git(['for-each-ref', '--format=%(refname:short)', 'refs/heads']);
  const subjects = await port.git(['log', '-n', RECENT_COMMITS, '--format=%s']);
  return mostNamedKey([
    ...weightedKeys(branches, BRANCH_WEIGHT),
    ...weightedKeys(subjects, SUBJECT_WEIGHT),
  ]);
}

/** The project keys a git read names, each with its weight; none where git failed, as `git log` does in a repository with no commits. */
function weightedKeys(ran: GitRun, weight: number): WeightedKey[] {
  if (ran.exitCode !== 0) return [];
  return [...ran.stdout.matchAll(KEY_IN_TEXT)]
    .map((match) => match[1] ?? '')
    .filter((key) => key.length >= MIN_KEY_LENGTH)
    .map((key) => ({ key, weight }));
}

function mostNamedKey(named: readonly WeightedKey[]): string | null {
  const counts = new Map<string, number>();
  for (const { key, weight } of named) counts.set(key, (counts.get(key) ?? 0) + weight);
  let best: string | null = null;
  for (const [key, count] of counts) {
    if (best === null || count > (counts.get(best) ?? 0)) best = key;
  }
  return best;
}

import { PROJECT_KEY_PATTERN } from '../store/index';

export const AGENTS_FILE = 'AGENTS.md';

export const BLOCK_START = '<!-- jira-workflows:start -->';
export const BLOCK_END = '<!-- jira-workflows:end -->';
const SPACE_LINE = new RegExp(
  `^New work items go to the \`(${PROJECT_KEY_PATTERN})\` space on \`([^\`]+)\``,
  'm',
);

export interface DefaultSpace {
  readonly key: string;
  readonly site: string;
}

export type BlockScan =
  | { readonly kind: 'absent' }
  | { readonly kind: 'present'; readonly space: DefaultSpace | null }
  | { readonly kind: 'malformed' };

/** Whether `AGENTS.md`'s text holds the managed block, and the default space it names. */
export function scanBlock(text: string | null): BlockScan {
  if (text === null) return { kind: 'absent' };
  const start = text.indexOf(BLOCK_START);
  const end = text.indexOf(BLOCK_END);
  if (start === -1 && end === -1) return { kind: 'absent' };
  if (start === -1 || end === -1 || end < start) return { kind: 'malformed' };
  if (text.indexOf(BLOCK_START, start + BLOCK_START.length) !== -1) return { kind: 'malformed' };
  if (text.indexOf(BLOCK_END, end + BLOCK_END.length) !== -1) return { kind: 'malformed' };
  const match = SPACE_LINE.exec(text.slice(start, end));
  if (match === null) return { kind: 'present', space: null };
  return { kind: 'present', space: { key: match[1] ?? '', site: match[2] ?? '' } };
}

/** `AGENTS.md`'s text with the managed block in place of the old one, or appended; `text` must not be malformed. */
export function withBlock(text: string | null, space: DefaultSpace | null): string {
  const block = renderBlock(space);
  if (text === null || text.trim() === '') return `${block}\n`;
  const start = text.indexOf(BLOCK_START);
  if (start === -1) return `${text.trimEnd()}\n\n${block}\n`;
  const end = text.indexOf(BLOCK_END) + BLOCK_END.length;
  return `${text.slice(0, start)}${block}${text.slice(end)}`;
}

export function renderBlock(space: DefaultSpace | null): string {
  const lines = [
    BLOCK_START,
    '## Jira workflows',
    '',
    'Use the `jira-workflows` skill before anything else when:',
    '',
    '- a work item key (`PROJ-123`) or a Jira URL appears in the prompt or the current branch name;',
    '- the user asks to work on, pick up, start, or claim a ticket;',
    '- the user asks to find, create, read, comment on, or move a ticket;',
    '- the user asks to publish the changes, open the pull request, or post the writeback for a ticket.',
  ];
  if (space !== null) {
    lines.push(
      '',
      `New work items go to the \`${space.key}\` space on \`${space.site}\` unless the user names another.`,
    );
  }
  lines.push(BLOCK_END);
  return lines.join('\n');
}

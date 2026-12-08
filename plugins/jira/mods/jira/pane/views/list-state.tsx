import { atom, read } from 'claude-code';
import type { EngineInterface, RenderElement } from 'claude-code';

import { age } from '../age';
import type { ViewContext } from '../chrome';
import { fit } from '../format';
import { SHOW_ARCHIVED_DEFAULT } from '../shared';
import type { Filter, ListNotice } from '../../types';

const rowsEpoch = atom({ plugin: 'jira', key: 'rowsEpoch' } as const, 0);
const codebase = atom({ plugin: 'jira', key: 'codebase' } as const, '');
const filter = atom({ plugin: 'jira', key: 'filter' } as const, 'codebase' as Filter);
const showArchived = atom({ plugin: 'jira', key: 'showArchived' } as const, SHOW_ARCHIVED_DEFAULT);
const hideDone = atom({ plugin: 'jira', key: 'hideDone' } as const, false);
const listNotice = atom({ plugin: 'jira', key: 'listNotice' } as const, null as ListNotice | null);
const isLoading = atom({ plugin: 'jira', key: 'isLoading' } as const, false);
const busyKey = atom({ plugin: 'jira', key: 'busyKey' } as const, null as string | null);
const lastError = atom({ plugin: 'jira', key: 'lastError' } as const, null as string | null);
const lastListedAt = atom({ plugin: 'jira', key: 'lastListedAt' } as const, null as string | null);

/** What the Epics and Recent work lists share, on every surface. */
export type ListState = {
  /** The rows' epoch, which the controls' keys carry. */
  epoch: number;
  scope: Filter;
  /** The repository `This repo` names. */
  codebase: string;
  isArchivedShown: boolean;
  isDoneHidden: boolean;
  isLoading: boolean;
  /** The key of the item a Refresh is reading. */
  busy: string | null;
  error: string | null;
  notice: ListNotice | null;
  /** When the list was read, or that it is being read. */
  stamp: string;
  now: number;
};

/** Call it before reading the rows: a drawing that has the new epoch has the rows written before it. */
export async function readListState($: EngineInterface): Promise<ListState> {
  const now = Date.now();
  const epoch = await read($, rowsEpoch);
  const loading = await read($, isLoading);
  const listedAt = await read($, lastListedAt);
  const listedAgo = listedAt ? `listed ${age(listedAt, now)} ago` : '';
  return {
    epoch,
    scope: await read($, filter),
    codebase: await read($, codebase),
    isArchivedShown: await read($, showArchived),
    isDoneHidden: await read($, hideDone),
    isLoading: loading,
    busy: await read($, busyKey),
    error: await read($, lastError),
    notice: await read($, listNotice),
    stamp: loading ? 'loading...' : listedAgo,
    now,
  };
}

/** The lines a list draws around its rows; each is `false` where there is nothing to say. */
export type ListLines = {
  errorLine: RenderElement | false;
  emptyLine: RenderElement | false;
  noticeLine: RenderElement | false;
};

/** `emptyText` is what a list with no rows says, by scope; pass null where the list has rows. */
export function listLines(
  ctx: ViewContext,
  { error, notice, isLoading, scope }: ListState,
  emptyText: Record<Filter, string> | null,
): ListLines {
  const { P, Text, bodyColumns } = ctx;
  return {
    errorLine: error !== null && <Text color={P.error}>{fit(error, bodyColumns)}</Text>,
    emptyLine: emptyText !== null && !isLoading && <Text dimColor>{emptyText[scope]}</Text>,
    noticeLine: notice !== null && (
      <Text color={notice.failed ? P.warning : P.success}>
        {fit(`${notice.failed ? '⚠' : '✓'} ${notice.text}`, bodyColumns)}
      </Text>
    ),
  };
}

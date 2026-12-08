import type { EngineInterface, RenderElement } from 'claude-code';

import {
  pressRelist,
  selectFilter,
  selectSort,
  toggleHideDone,
  toggleShowArchived,
} from '../actions';
import type { ViewContext } from '../chrome';
import { shortCodebase } from '../format';
import { RELIST_LABEL, footerKey } from '../shared';
import { SORT_OPTIONS, SORT_SELECT_LABEL } from '../sort';
import type { Filter, SortBy } from '../../types';
import { actionLinks } from './action-links';
import type { ListState } from './list-state';

type ListControls = {
  /** The list tab the Sort choice belongs to. */
  which: 'list' | 'recent';
  sortBy: SortBy;
  state: ListState;
};

/** The row over a list off the terminal: which repos, which order, what is hidden, and when it was read. */
export function listControls(
  $: EngineInterface,
  ctx: ViewContext,
  controls: ListControls,
): RenderElement {
  const { Text, ui } = ctx;
  const { Box, Select } = ui;
  const { which, sortBy, state } = controls;
  const { epoch } = state;
  const repo = shortCodebase(state.codebase);
  const scopes: readonly { value: Filter; label: string }[] = [
    { value: 'codebase', label: repo === '' ? 'This repo' : `This repo · ${repo}` },
    { value: 'all', label: 'All repos' },
  ];
  return (
    <Box flexDirection="row" gap="sm" flexWrap="wrap" alignItems="center">
      <Select
        key={footerKey('filter', epoch)}
        options={scopes}
        value={state.scope}
        // The Select answers with one of the `scopes` values it was given.
        onSelect={(value) => void selectFilter($, value as Filter)}
      />
      <Select
        key={footerKey('sort', epoch)}
        label={SORT_SELECT_LABEL}
        options={SORT_OPTIONS}
        value={sortBy}
        // The Select answers with one of the `SORT_OPTIONS` values it was given.
        onSelect={(value) => void selectSort($, which, value as SortBy)}
      />
      {actionLinks(ctx, `shown:${epoch}`, [
        {
          kind: 'press',
          id: 'done',
          label: state.isDoneHidden ? 'Show done' : 'Hide done',
          onPress: () => void toggleHideDone($),
        },
        {
          kind: 'press',
          id: 'archived',
          label: state.isArchivedShown ? 'Hide archived' : 'Show archived',
          onPress: () => void toggleShowArchived($),
        },
      ])}
      <Box flexGrow={1} />
      <Text size="footnote" dimColor>
        {state.stamp}
      </Text>
      {actionLinks(ctx, 'relist', [
        {
          kind: 'press',
          id: 'relist',
          label: RELIST_LABEL,
          onPress: () => void pressRelist($),
        },
      ])}
    </Box>
  );
}

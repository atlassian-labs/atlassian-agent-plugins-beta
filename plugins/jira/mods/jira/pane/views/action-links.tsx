import type { EngineInterface, RenderElement } from 'claude-code';

import { browseUrl } from '../../store/index';
import { archiveItem, refreshWorkItem } from '../actions';
import type { ViewContext } from '../chrome';
import { archiveLabel } from '../format';
import type { Reference } from '../../types';

/** One of a row of actions drawn as links: a press in the pane, a page the surface opens, or words that do nothing. */
type LinkAction =
  | { kind: 'press'; id: string; label: string; onPress: () => void }
  | { kind: 'open'; label: string; href: string }
  | { kind: 'idle'; label: string };

/** Where a pressed action's link points: an address nothing serves, told apart by the action's id. */
export const ACTION_URL = 'https://jira-pane.invalid/';

/** A row of actions as the links of one markdown block: a native button would draw each label in its own colour. */
export function actionLinks(
  ctx: ViewContext,
  key: string,
  actions: readonly LinkAction[],
): RenderElement {
  const pressed = new Map<string, () => void>(
    actions.flatMap((action) =>
      action.kind === 'press' ? [[`${ACTION_URL}${action.id}`, action.onPress] as const] : [],
    ),
  );
  const text = actions
    .map((action) => {
      if (action.kind === 'idle') return action.label;
      const href = action.kind === 'open' ? action.href : `${ACTION_URL}${action.id}`;
      return `[${action.label}](${href})`;
    })
    .join(' · ');
  return (
    <ctx.ui.Box flexShrink={0}>
      <ctx.ui.Markdown
        key={key}
        text={text}
        pressableLinks={[...pressed.keys()]}
        onLinkPress={(link) => pressed.get(link.href)?.()}
      />
    </ctx.ui.Box>
  );
}

type ListedItem = {
  /** The list the item is archived on. */
  list: 'epics' | 'recent';
  item: Reference & { readonly isArchived: boolean };
  /** Whether a Refresh is reading the item. */
  isBusy: boolean;
};

/** The actions a row of either list offers on its item: its page in Jira, a fresh read, and archiving. */
export function listedItemActions(
  $: EngineInterface,
  { list, item, isBusy }: ListedItem,
): { open: LinkAction; refresh: LinkAction; archive: LinkAction } {
  return {
    open: { kind: 'open', label: 'Open in Jira', href: browseUrl(item) },
    refresh: isBusy
      ? { kind: 'idle', label: 'Refreshing...' }
      : {
          kind: 'press',
          id: 'refresh',
          label: 'Refresh',
          onPress: () => void refreshWorkItem($, item),
        },
    archive: {
      kind: 'press',
      id: 'archive',
      label: archiveLabel(item.isArchived),
      onPress: () =>
        void archiveItem(
          $,
          { list, siteUrl: item.siteUrl, key: item.key },
          { isArchived: !item.isArchived },
        ),
    },
  };
}

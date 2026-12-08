import type { EngineInterface, RenderElement } from 'claude-code';

import { age } from '../age';
import type { ViewContext } from '../chrome';
import { BLOCKED_GLYPH } from '../format';
import { markdownOf } from '../rich-text';
import { viewItem } from '../show-item';
import { isBlocker } from '../../store/index';
import type { FullItem, ItemChildren, Reference, ShownItem } from '../../types';
import { actionLinks } from './action-links';
import {
  CHILDREN_HEADING,
  EMPTY_COMMENT,
  childrenFacts,
  commentByline,
  commentsLabel,
  optionalFacts,
} from './item-labels';
import type { ItemShown } from './item-shown';
import { keyLabel, lozenge, mainButton } from './native-rows';
import { isDone } from '../../recent-work/index';

/** The Item tab off the terminal before any item is asked for. */
export function nativeNoItem(ctx: ViewContext, back: ItemShown['back']): RenderElement {
  return (
    <ctx.ui.Box flexDirection="column" width="100%">
      {backLink(ctx, back)}
      <ctx.Text dimColor>
        No work item chosen. Open one from a list, or run /jira-show KEY-1.
      </ctx.Text>
    </ctx.ui.Box>
  );
}

/** The Item tab off the terminal: the title and facts, the actions, the children of an item above epic level, then the description and comments of an item read in full. */
export function nativeItem($: EngineInterface, ctx: ViewContext, shown: ItemShown): RenderElement {
  const { Text, ui } = ctx;
  const { item } = shown;
  if (item === undefined) return unreadItem(ctx, shown);
  return (
    <ui.Box flexDirection="column" width="100%">
      {backLink(ctx, shown.back)}
      <Text mono size="footnote" dimColor>
        {item.key}
      </Text>
      <Text size="heading" weight="semibold" wrap="wrap">
        {item.summary}
      </Text>
      {shown.notices}
      {headline($, ctx, item)}
      <Text size="footnote" dimColor>
        {timeline(item, shown)}
      </Text>
      {actionRow(ctx, shown)}
      {item.detail === 'full' && factRows(ctx, item)}
      {shown.children !== undefined && childList($, ctx, shown.children)}
      {item.detail === 'full' && writtenDetail(ctx, item, shown)}
    </ui.Box>
  );
}

/** An item no read has answered with: its key, what the read said, and its actions once no read is under way. */
function unreadItem(ctx: ViewContext, shown: ItemShown): RenderElement {
  const { Text, ui } = ctx;
  return (
    <ui.Box flexDirection="column" width="100%">
      {backLink(ctx, shown.back)}
      <Text mono size="footnote" dimColor>
        {shown.key}
      </Text>
      {shown.notices}
      <Text size="footnote" dimColor>
        {shown.stamp}
      </Text>
      {!shown.refresh.isReading && actionRow(ctx, shown)}
    </ui.Box>
  );
}

function backLink(ctx: ViewContext, back: ItemShown['back']): RenderElement {
  return actionLinks(ctx, 'back', [{ kind: 'press', id: 'back', ...back }]);
}

/** Start with Claude, the view's one main action where the item offers it, beside Refresh. */
function actionRow(ctx: ViewContext, { workOn, refresh }: ItemShown): RenderElement {
  return (
    <ctx.ui.Box flexDirection="row" gap="md" alignItems="center" marginTop="sm">
      {workOn !== undefined &&
        mainButton(
          ctx,
          { key: 'work-on', label: workOn.label, onPress: workOn.onPress },
          workOn.isBusy ? 'busy' : 'ready',
        )}
      {actionLinks(ctx, 'item-actions', [
        refresh.isReading
          ? { kind: 'idle', label: refresh.label }
          : { kind: 'press', id: 'refresh', ...refresh },
      ])}
    </ctx.ui.Box>
  );
}

/** The status lozenge beside what the item is, whose it is, its parent and the unfinished items that block it. */
function headline($: EngineInterface, ctx: ViewContext, item: ShownItem): RenderElement {
  const { Text, P, ui } = ctx;
  const { parent } = item;
  const blockers = unfinishedBlockers(item);
  const facts = [
    item.type.name,
    ...(item.priority ? [item.priority.name] : []),
    item.assignee?.displayName ?? 'Unassigned',
    ...(item.detail === 'full' && item.resolution ? [`resolved ${item.resolution.name}`] : []),
  ].join(' · ');
  return (
    <ui.Box flexDirection="row" gap="sm" alignItems="center" marginTop="xs" flexWrap="wrap">
      {lozenge(ctx, item.status)}
      <Text size="footnote" dimColor>
        {facts}
      </Text>
      {parent && (
        <Text size="footnote" dimColor>
          Parent
        </Text>
      )}
      {parent &&
        actionLinks(ctx, `parent:${parent.key}`, [
          {
            kind: 'press',
            id: 'parent',
            label: parent.key,
            onPress: () => void viewItem($, parent),
          },
        ])}
      {blockers.length > 0 && (
        <Text size="footnote" color={P.error}>
          {`${BLOCKED_GLYPH} Blocked by`}
        </Text>
      )}
      {blockers.length > 0 &&
        actionLinks(
          ctx,
          `blockers:${item.key}`,
          blockers.map((blocker) => ({
            kind: 'press',
            id: `blocker:${blocker.key}`,
            label: blocker.key,
            onPress: () => void viewItem($, blocker),
          })),
        )}
    </ui.Box>
  );
}

/** The items that block this one and are not yet done, on any epic. */
function unfinishedBlockers(item: ShownItem): Reference[] {
  return (item.links ?? [])
    .filter((link) => isBlocker(link) && !isDone(link))
    .map((link) => link.item);
}

/** When the item was made, changed and read, as far as the read says. */
function timeline(item: ShownItem, { stamp, now }: ItemShown): string {
  const dates =
    item.detail === 'full'
      ? [`Created ${age(item.createdAt, now)} ago`, `updated ${age(item.updatedAt, now)} ago`]
      : [];
  if (item.detail === 'full' && item.reporter)
    dates.push(`reported by ${item.reporter.displayName}`);
  return [...dates, ...(stamp === '' ? [] : [stamp])].join(' · ');
}

/** The optional facts, which only an item read in full has. */
function factRows(ctx: ViewContext, item: FullItem): RenderElement[] {
  const { Text, ui } = ctx;
  return optionalFacts(item).map(([name, value]) => (
    <ui.Box flexDirection="row" gap="sm">
      <Text size="footnote" dimColor>
        {name}
      </Text>
      <Text size="footnote" wrap="wrap">
        {value}
      </Text>
    </ui.Box>
  ));
}

/** Fills a shorter key to the longest, so the summaries start in one column: a no-break space, which keeps its width at a text's end. */
const KEY_FILL = '\u00A0';

/** The children of an item above epic level: a heading over a row each, its summary the press that shows it beside its status. */
function childList($: EngineInterface, ctx: ViewContext, children: ItemChildren): RenderElement {
  const { Text, ui } = ctx;
  const { Box, Button } = ui;
  const keyWidth = Math.max(0, ...children.rows.map((child) => child.key.length));
  return (
    <Box key="children" flexDirection="column" marginTop="md">
      <Box flexDirection="row" gap="sm" alignItems="center">
        <Text weight="semibold">{CHILDREN_HEADING}</Text>
        <Text size="footnote" dimColor>
          {childrenFacts(children)}
        </Text>
      </Box>
      {children.rows.map((child) => (
        <Box
          key={`child:${child.key}`}
          flexDirection="row"
          gap="sm"
          alignItems="center"
          flexShrink={0}
        >
          {keyLabel(ctx, child.key.padEnd(keyWidth, KEY_FILL))}
          <Box flexGrow={1} flexShrink={1} minWidth={0}>
            <Button key={`view:${child.key}`} plain onPress={() => void viewItem($, child)}>
              <Text dimColor={isDone(child)} wrap="truncate-end">
                {child.summary}
              </Text>
            </Button>
          </Box>
          {lozenge(ctx, child.status)}
        </Box>
      ))}
    </Box>
  );
}

/** What an item read in full has written on it: its description and its comments. */
function writtenDetail(
  ctx: ViewContext,
  item: FullItem,
  { comments, now }: ItemShown,
): RenderElement[] {
  const { Text, ui } = ctx;
  const { Box, Button } = ui;
  return [
    <Box key="description" marginTop="md" flexDirection="column">
      {item.description === undefined ? (
        <Text dimColor>No description.</Text>
      ) : (
        ctx.drawMarkdown(markdownOf(item.description))
      )}
    </Box>,
    <Box marginTop="md" flexDirection="column">
      <Button
        key="comments"
        plain
        dimColor={comments.held.length === 0}
        onPress={comments.onToggle}
      >
        {`${comments.isOpen ? '▾' : '▸'} ${commentsLabel(item.commentTotal, comments.held.length)}`}
      </Button>
      {comments.isOpen &&
        comments.held.map((comment) => {
          const body = markdownOf(comment.body);
          return (
            <Box key={`comment:${comment.id}`} flexDirection="column" marginTop="sm">
              <Text size="footnote" dimColor>
                {commentByline(comment, now)}
              </Text>
              {body === '' ? <Text dimColor>{EMPTY_COMMENT}</Text> : ctx.drawMarkdown(body)}
            </Box>
          );
        })}
    </Box>,
  ];
}

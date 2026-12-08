import type { EngineInterface, RenderElement } from 'claude-code';

import { openGraph } from '../actions';
import { age } from '../age';
import type { ViewContext } from '../chrome';
import { fit, marker } from '../format';
import { markdownOf } from '../rich-text';
import { viewItem } from '../show-item';
import type { FullItem, ItemChildren, ItemComment } from '../../types';
import {
  CHILDREN_HEADING,
  EMPTY_COMMENT,
  childrenFacts,
  commentByline,
  commentsLabel,
  optionalFacts,
} from './item-labels';
import type { ItemShown } from './item-shown';
import { keyPad, viewKey } from './terminal-rows';
import { isDone } from '../../recent-work/index';

/** Columns a fact's name is padded to, so the values line up. */
const LABEL_WIDTH = 13;

/** The Item tab on the terminal before any item is asked for. */
export function terminalNoItem(ctx: ViewContext, back: ItemShown['back']): RenderElement {
  const { P, Text, ui } = ctx;
  return (
    <ui.Box flexDirection="column" width="100%" backgroundColor={P.background}>
      <Text dimColor>
        No work item chosen. Press View on a row of a list, or run /jira-show KEY-1.
      </Text>
      <ui.Box marginTop={1}>{backButton(ctx, back.onPress)}</ui.Box>
    </ui.Box>
  );
}

/** The Item tab on the terminal: the item's facts in padded columns, the children of one above epic level, its description and comments, then a row of buttons. */
export function terminalItem(
  $: EngineInterface,
  ctx: ViewContext,
  shown: ItemShown,
): RenderElement {
  const { P, Text, ui } = ctx;
  const { Box, Button } = ui;
  const { key, item, notices, stamp, workOn, refresh, comments, children, epicKey, now } = shown;

  const isLoading = item === undefined && refresh.isReading;
  const buttons = (
    <Box gap={2} marginTop={1}>
      {!isLoading && workOn !== undefined && (
        <Button key="work-on" hotkey="w" dimColor={workOn.isBusy} onPress={workOn.onPress}>
          <Text color={workOn.isBusy ? P.dim : P.success}>{workOn.label}</Text>
        </Button>
      )}
      <Button
        key="refresh-item"
        hotkey="r"
        dimColor={refresh.isReading}
        label={refresh.label}
        onPress={refresh.onPress}
      />
      {epicKey !== undefined && (
        <Button
          key="graph-item"
          hotkey="g"
          onPress={() => void openGraph($, epicKey, epicKey === key ? undefined : key)}
        >
          Graph
        </Button>
      )}
      {backButton(ctx, shown.back.onPress)}
    </Box>
  );

  if (item === undefined) {
    return (
      <Box flexDirection="column" width="100%" backgroundColor={P.background}>
        <Box justifyContent="space-between">
          <Text bold>{key}</Text>
          <Text dimColor>{stamp}</Text>
        </Box>
        {notices}
        {buttons}
      </Box>
    );
  }

  const mark = marker(item.status.category);
  const label = (text: string) => <Text dimColor>{text.padEnd(LABEL_WIDTH)}</Text>;
  const { parent } = item;

  return (
    <Box flexDirection="column" width="100%" backgroundColor={P.background}>
      <Box justifyContent="space-between">
        <Text bold>{item.key}</Text>
        <Text dimColor>{stamp}</Text>
      </Box>
      <Text bold wrap="wrap">
        {item.summary}
      </Text>
      {notices}

      <Box flexDirection="row" gap={2} marginTop={1}>
        <Text color={P[mark.color]}>{`${mark.glyph} ${item.status.name}`}</Text>
        <Text dimColor>{item.type.name}</Text>
        {item.priority && <Text dimColor>{`priority ${item.priority.name}`}</Text>}
        {item.detail === 'full' && item.resolution && (
          <Text dimColor>{`resolved ${item.resolution.name}`}</Text>
        )}
      </Box>
      <Box flexDirection="row">
        {label('Assignee')}
        <Text>{item.assignee?.displayName ?? 'unassigned'}</Text>
        {item.detail === 'full' && item.reporter && (
          <Text dimColor>{`   reported by ${item.reporter.displayName}`}</Text>
        )}
      </Box>
      {parent && (
        <Box flexDirection="row">
          {label('Parent')}
          <Button key={`parent:${parent.key}`} plain onPress={() => void viewItem($, parent)}>
            <Text underline>{parent.key}</Text>
          </Button>
        </Box>
      )}
      {item.detail === 'full' && drawFacts(ctx, item, now)}
      {children !== undefined && drawChildren($, ctx, children)}
      {item.detail === 'full' && drawDescription(ctx, item)}
      {item.detail === 'full' && (
        <Box marginTop={1} flexDirection="column">
          <Button key="comments" hotkey="c" plain onPress={comments.onToggle}>
            <Text bold dimColor={comments.held.length === 0}>
              {`${comments.isOpen ? '▾' : '▸'} ${commentsLabel(item.commentTotal, comments.held.length)}`}
            </Text>
          </Button>
          {comments.isOpen && comments.held.map((comment) => drawComment(ctx, comment, now))}
        </Box>
      )}

      {buttons}
      <Text dimColor wrap="truncate">
        {[
          ...(workOn === undefined ? [] : ['w start with Claude (again to cancel while queued)']),
          'r refresh · c comments · g graph · b back · Esc returns focus',
        ].join(' · ')}
      </Text>
    </Box>
  );
}

function backButton(ctx: ViewContext, onPress: () => void): RenderElement {
  return (
    <ctx.ui.Button key="back" hotkey="b" plain onPress={onPress}>
      <ctx.Text dimColor>Back</ctx.Text>
    </ctx.ui.Button>
  );
}

/** The rows of facts only an item read in full has, and its dates. */
function drawFacts(ctx: ViewContext, item: FullItem, now: number): RenderElement {
  const { Text, ui } = ctx;
  const { Box } = ui;
  return (
    <Box key="facts" flexDirection="column">
      {optionalFacts(item).map(([what, value]) => (
        <Box flexDirection="row">
          <Text dimColor>{what.padEnd(LABEL_WIDTH)}</Text>
          <Text wrap="truncate">{value}</Text>
        </Box>
      ))}
      <Box flexDirection="row">
        <Text dimColor>{'Timeline'.padEnd(LABEL_WIDTH)}</Text>
        <Text dimColor>
          {`created ${age(item.createdAt, now)} ago · updated ${age(item.updatedAt, now)} ago`}
        </Text>
      </Box>
    </Box>
  );
}

/** The children of an item above epic level: a heading over a row each, its key the press that shows it. */
function drawChildren($: EngineInterface, ctx: ViewContext, children: ItemChildren): RenderElement {
  const { P, Text, ui, bodyColumns: width } = ctx;
  const { Box } = ui;
  const statusWidth = Math.max(0, ...children.rows.map((child) => child.status.name.length));
  return (
    <Box key="children" marginTop={1} flexDirection="column">
      <Box flexDirection="row">
        <Text bold>{CHILDREN_HEADING}</Text>
        <Text dimColor>{` · ${childrenFacts(children)}`}</Text>
      </Box>
      {children.rows.map((child) => {
        const mark = marker(child.status.category);
        const status = child.status.name.padEnd(statusWidth);
        const head = `${mark.glyph} ${child.key}${keyPad(child.key)} ${status} `;
        return (
          <Box key={`child:${child.key}`} flexDirection="row" flexShrink={0}>
            <Text color={P[mark.color]}>{`${mark.glyph} `}</Text>
            {viewKey($, ctx, { item: child, dim: false })}
            <Text>{keyPad(child.key)}</Text>
            <Text dimColor>{` ${status} `}</Text>
            <Text wrap="truncate" dimColor={isDone(child)}>
              {fit(child.summary, width - head.length)}
            </Text>
          </Box>
        );
      })}
    </Box>
  );
}

function drawDescription(ctx: ViewContext, item: FullItem): RenderElement {
  const { Text, drawMarkdown, ui } = ctx;
  const description = item.description === undefined ? '' : markdownOf(item.description);
  return (
    <ui.Box key="description" marginTop={1} flexDirection="column">
      {description === '' ? <Text dimColor>No description.</Text> : drawMarkdown(description)}
    </ui.Box>
  );
}

function drawComment(ctx: ViewContext, comment: ItemComment, now: number): RenderElement {
  const { Text, drawMarkdown, ui } = ctx;
  const body = markdownOf(comment.body);
  return (
    <ui.Box key={`comment:${comment.id}`} flexDirection="column" marginTop={1}>
      <Text dimColor>{commentByline(comment, now)}</Text>
      {body === '' ? <Text dimColor>{EMPTY_COMMENT}</Text> : drawMarkdown(body)}
    </ui.Box>
  );
}

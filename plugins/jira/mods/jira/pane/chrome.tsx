import { atom, read } from 'claude-code';
import type { ElementTable, EngineInterface, RenderElement } from 'claude-code';

import { browseUrl, splitKey, type WorkItemReference } from '../store/index';
import { selectTab, toggleTheme } from './actions';
import { listed, shownRows } from './format';
import { blocksOf } from './markdown';
import type { Span } from './markdown';
import { DEFAULT_THEME, followsHostTheme, HOST_PALETTE, otherTheme, PALETTES } from './palette';
import type { Palette } from './palette';
import { END_MARKER, PAST_END_STEPS, pastEndMarker } from './scroll';
import {
  DEFAULT_VIEW,
  DRAFT_TAB_NAME,
  NO_ITEM,
  SETTING_DEFAULTS,
  SHOW_ARCHIVED_DEFAULT,
  VIEW_NAME,
} from './shared';
import type { DraftReview, EpicRow, RecentGroup, TextReview, Theme, View } from '../types';

const view = atom({ plugin: 'jira', key: 'view' } as const, DEFAULT_VIEW);
const showEpicsTab = atom(
  { plugin: 'jira', key: 'showEpicsTab' } as const,
  SETTING_DEFAULTS.showEpicsTab,
);
const showRecentWorkTab = atom(
  { plugin: 'jira', key: 'showRecentWorkTab' } as const,
  SETTING_DEFAULTS.showRecentWorkTab,
);
/** The body's scroll: rows from the top, valid for the view named. The engine has nothing to scroll in a framed pane, so the pane keeps its own. */
const scroll = atom(
  { plugin: 'jira', key: 'scroll' } as const,
  { view: 'list', offset: 0 } as { view: View; offset: number },
);
const recent = atom({ plugin: 'jira', key: 'recent' } as const, [] as RecentGroup[]);
const theme = atom({ plugin: 'jira', key: 'theme' } as const, DEFAULT_THEME as Theme);
const graphEpic = atom({ plugin: 'jira', key: 'graphEpic' } as const, null as string | null);
const itemView = atom({ plugin: 'jira', key: 'item' } as const, NO_ITEM);
const draftReview = atom(
  { plugin: 'jira', key: 'draftReview' } as const,
  null as DraftReview | null,
);
const textReview = atom({ plugin: 'jira', key: 'textReview' } as const, null as TextReview | null);
const epics = atom({ plugin: 'jira', key: 'epics' } as const, [] as EpicRow[]);
const expanded = atom({ plugin: 'jira', key: 'expanded' } as const, null as string | null);
const selected = atom({ plugin: 'jira', key: 'selected' } as const, null as string | null);
const openChild = atom({ plugin: 'jira', key: 'openChild' } as const, null as string | null);
const hideDone = atom({ plugin: 'jira', key: 'hideDone' } as const, false);
const showArchived = atom({ plugin: 'jira', key: 'showArchived' } as const, SHOW_ARCHIVED_DEFAULT);
const openRecent = atom({ plugin: 'jira', key: 'openRecent' } as const, null as string | null);
const collapsedProjects = atom(
  { plugin: 'jira', key: 'collapsedProjects' } as const,
  [] as string[],
);

/** The engine's elements for one render: Box, Button, Link, Text and the rest. */
type Ui = ReturnType<EngineInterface['ui']['resolve']>;

/** Text in the palette's colours; the views draw all their text with it. */
type TextComponent = (props: Parameters<Ui['Text']>[0]) => RenderElement;

/**
 * What a view needs to draw itself, built once per render by
 * `buildViewContext`: the engine's elements, the palette and the elements
 * drawn in it, and the sizes of the pane body. It holds no `$`: the engine's checker refuses a `$` put
 * in an object, so each view takes `$` as its own argument.
 */
export type ViewContext = {
  ui: Ui;
  P: Palette;
  Text: TextComponent;
  /**
   * Wraps a view's body: the view tabs above, the Settings, Guide and theme row below, the body
   * clipped between. `pinnedBelow` sits under the clipped body and above that footer, outside the
   * clip: a view's own footer controls belong there, not in `body`, so a scroll of the body never
   * carries them along. Off the terminal nothing is pinned: `pinnedBelow` leads the body and the
   * whole view scrolls.
   */
  frame: (body: RenderElement, pinnedBelow?: RenderElement) => RenderElement;
  /** A description or comment: block by block in the palette on the terminal, the surface's own markdown elsewhere. */
  drawMarkdown: (markdown: string) => RenderElement[];
  /** The surface's vector element; null on the terminal, which draws none. */
  Svg: ElementTable<'desktop'>['Svg'] | null;
  /** False where the surface draws the pane natively: text inside a Button loses its colour there, and its face is proportional. */
  isTerminal: boolean;
  /** True where one box is laid over another, so a press can cover what a Button cannot hold: the desktop alone. */
  hasPressArea: boolean;
  /** True where the surface draws a control for Enter beside every field, whatever its label: the desktop alone. */
  hasEnterControl: boolean;
  /** The view the tab row has chosen. */
  current: View;
  /** The view drawn where `view` is picked: the one itself, or the tab that stands in for one not shown. */
  viewDrawnFor: (view: View) => View;
  bodyColumns: number;
  viewportRows: number | undefined;
  bodyRows: number | undefined;
};

/** The sizes of the pane body, read off the render event. */
type BodySize = Pick<ViewContext, 'bodyColumns' | 'viewportRows' | 'bodyRows'>;

const themeName = (theme: Theme) => (theme === 'dark' ? 'Dark' : 'Light');

export async function buildViewContext(
  $: EngineInterface,
  { ui, surface, size }: { readonly ui: Ui; readonly surface: string; readonly size: BodySize },
): Promise<ViewContext> {
  const { Box, Button, Link, Markdown, Select, Text: Plain } = ui;
  const mode = await read($, theme);
  const followsHost = followsHostTheme(surface);
  const P: Palette = followsHost ? HOST_PALETTE : PALETTES[mode];
  // Text in the palette's colours: plain text in `text`, a dim run in `dim`,
  // a hover that un-dims in `text`. The engine's own `dimColor` is left out:
  // it draws in the engine theme's dim colour, which the toggle is here to
  // replace.
  type TextArgs = Parameters<typeof Plain>[0];
  const Text = ({ color, dimColor, hover, children, ...rest }: TextArgs) => (
    <Plain
      {...rest}
      color={color ?? (dimColor ? P.dim : P.text)}
      hover={hover?.dimColor === false ? { ...hover, dimColor: undefined, color: P.text } : hover}
    >
      {children}
    </Plain>
  );
  // A button's string label in the palette's colours: the engine draws it in its own theme's text
  // colour, which is near-invisible on the light palette under a dark engine theme. A button given
  // elements (the tabs) already draws them with `Text`, so is left as it is.
  type ButtonArgs = Parameters<typeof ui.Button>[0];
  const PaletteButton = ({ children, label: labelProp, ...rest }: ButtonArgs) => {
    // A lone string child may arrive as a one-item array. A `label` prop stands in for the child.
    const given = Array.isArray(children) ? children : [children];
    const parts = given.every((part) => part === undefined || part === '') ? [labelProp] : given;
    const label = parts.every((part) => typeof part === 'string') ? parts.join('') : undefined;
    // A native primary button fills its face and colours its label to suit: `Text` on it is unreadable.
    const surfaceColoursLabel = followsHost && rest.variant === 'primary';
    if (label === undefined || surfaceColoursLabel)
      return (
        <Button {...rest} label={labelProp}>
          {children}
        </Button>
      );
    // Elements in place of the label need an explicit key, which a string label would have supplied.
    return (
      <Button key={rest.key ?? label} {...rest}>
        <Text dimColor={rest.dimColor}>{label}</Text>
      </Button>
    );
  };
  // The engine's Markdown element takes no palette, so the terminal draws block by block; list items get no blank row between them.
  const inline = (spans: Span[]) =>
    spans.map((span) =>
      span.style === undefined ? (
        span.text
      ) : (
        <Text
          color={span.style === 'code' || span.style === 'link' ? P.accent : undefined}
          bold={span.style === 'bold'}
          italic={span.style === 'italic'}
          underline={span.style === 'link'}
        >
          {span.text}
        </Text>
      ),
    );
  const drawMarkdown = (markdown: string): RenderElement[] => {
    if (followsHost) return [<Markdown text={markdown} />];
    return blocksOf(markdown).map((block, i, all) => {
      const gap = i === 0 || (block.kind === 'item' && all[i - 1]?.kind === 'item') ? 0 : 1;
      switch (block.kind) {
        case 'heading':
          return (
            <Box marginTop={gap}>
              <Text bold wrap="wrap">
                {inline(block.spans)}
              </Text>
            </Box>
          );
        case 'item':
        case 'quote':
          return (
            <Box flexDirection="row" marginTop={gap}>
              <Box flexShrink={0}>
                <Text dimColor={block.kind === 'quote'}>
                  {block.kind === 'item' ? `${'  '.repeat(block.indent)}${block.marker} ` : '│ '}
                </Text>
              </Box>
              <Box flexGrow={1} flexShrink={1}>
                <Text wrap="wrap" dimColor={block.kind === 'quote'}>
                  {inline(block.spans)}
                </Text>
              </Box>
            </Box>
          );
        case 'code':
          return (
            <Box flexDirection="column" marginTop={gap}>
              {block.lines.map((line) => (
                <Text color={P.accent} wrap="truncate">{`  ${line}`}</Text>
              ))}
            </Box>
          );
        default:
          return (
            <Box marginTop={gap}>
              <Text wrap="wrap">{inline(block.spans)}</Text>
            </Box>
          );
      }
    });
  };
  const epicsShown = await read($, showEpicsTab);
  const recentShown = await read($, showRecentWorkTab);
  const waitingName =
    (await read($, draftReview)) === null ? (await read($, textReview))?.tabName : DRAFT_TAB_NAME;
  const reviewShown = waitingName !== undefined;
  // A tab not shown is never the view drawn, whatever the view atom still holds.
  const chosen = await read($, view);
  const tabsShown = { epicsShown, recentShown, graphShown: !followsHost, reviewShown };
  const current = shownView(chosen, tabsShown);
  const held = await read($, scroll);
  const offset = held.view === current ? held.offset : 0;
  const graphKey = await read($, graphEpic);
  const shown = await read($, itemView);
  const itemKey = shown.reference?.key;
  // The rows the list tabs draw, which their counts are of.
  const doneHidden = await read($, hideDone);
  const filters = { showArchived: await read($, showArchived), hideDone: doneHidden };
  const stored = await read($, epics);
  const list = shownRows(stored, filters);
  const recentItems = (await read($, recent)).flatMap((group) => shownRows(group.items, filters));
  const tab = (which: View, text: string, hotkey: string) => {
    const isCurrent = current === which;
    return (
      <Button key={`tab:${which}`} hotkey={hotkey} plain onPress={() => void selectTab($, which)}>
        <Text bold={isCurrent} inverse={isCurrent} dimColor={!isCurrent}>{` ${text} `}</Text>
      </Button>
    );
  };
  // The work item the view is on: the open epic, the selected graph node (else its epic), the item shown.
  const open = await read($, expanded);
  const sel = await read($, selected);
  const openedChild = await read($, openChild);
  const openedRecent = await read($, openRecent);
  const collapsed = await read($, collapsedProjects);
  const graphRow = stored.find((row) => row.key === graphKey);
  let target: WorkItemReference | undefined;
  if (current === 'list') {
    const epicRow = list.find((row) => row.key === open);
    // An open child row's Open is the one the footer follows; it counts only under the open epic, while its row is listed.
    const child = listed(epicRow?.children ?? [], doneHidden).find(
      (row) => row.key === openedChild,
    );
    target = child ?? epicRow;
  } else if (current === 'recent') {
    // The row is drawn only while its project is expanded.
    target = recentItems.find(
      (item) => item.key === openedRecent && !collapsed.includes(splitKey(item.key).projectKey),
    );
  } else if (current === 'graph') {
    target = graphRow?.children.find((row) => row.key === sel) ?? graphRow;
  } else if (current === 'item') {
    target = shown.reference ?? undefined;
  }
  // The view tabs are the pane's primary triggers, so they sit in the header.
  const viewTabs: Array<[View, string]> = [];
  if (recentShown) viewTabs.push(['recent', `${VIEW_NAME.recent} (${recentItems.length})`]);
  viewTabs.push(['item', itemKey ?? VIEW_NAME.item]);
  if (epicsShown) viewTabs.push(['list', `${VIEW_NAME.list} (${list.length})`]);
  // Off the terminal an open epic lists its own children in blocking order, in the graph's place.
  if (!followsHost)
    viewTabs.push(['graph', graphKey === null ? VIEW_NAME.graph : `${graphKey} graph`]);
  // The menu names what waits; the terminal's tab row has room for one word.
  if (waitingName !== undefined)
    viewTabs.push(['review', followsHost ? waitingName : VIEW_NAME.review]);
  const openTarget =
    target === undefined ? null : <Link href={browseUrl(target)} label={`⧉ ${target.key}`} />;
  const tabs = (
    <Box flexDirection="row" width="100%" gap={1} marginBottom={1} flexShrink={0}>
      {viewTabs.map(([which, text], i) => tab(which, text, String(i + 1)))}
      <Box flexGrow={1} />
      {openTarget}
    </Box>
  );
  // Off the terminal every view is one pick of a single menu, Settings, the Guide, Feedback and Setup included.
  const menu = (
    <Box flexDirection="row" width="100%" gap={1} marginBottom={1} flexShrink={0}>
      <Select
        key="view"
        options={[
          ...viewTabs,
          ['settings', VIEW_NAME.settings] as const,
          ['guide', VIEW_NAME.guide] as const,
          ['feedback', VIEW_NAME.feedback] as const,
          ['setup', VIEW_NAME.setup] as const,
        ].map(([value, label]) => ({ value, label }))}
        value={current}
        onSelect={(value) => void selectTab($, value as View)}
      />
      <Box flexGrow={1} />
      {openTarget}
    </Box>
  );

  // Settings, the Guide, Feedback and Setup are tabs in all but place, with the theme toggle where the pane has
  // colours of its own to switch: the bottom row, on every view.
  const footer = (
    <Box flexDirection="row" width="100%" gap={1} marginTop={1} flexShrink={0}>
      {tab('settings', VIEW_NAME.settings, String(viewTabs.length + 1))}
      {tab('guide', VIEW_NAME.guide, String(viewTabs.length + 2))}
      {tab('feedback', VIEW_NAME.feedback, String(viewTabs.length + 3))}
      {tab('setup', VIEW_NAME.setup, String(viewTabs.length + 4))}
      <Box flexGrow={1} />
      {followsHost ? null : (
        <Button key="theme" hotkey="m" plain onPress={() => void toggleTheme($)}>
          <Text
            dimColor
          >{`${otherTheme(mode) === 'dark' ? '☾' : '☀'} ${themeName(otherTheme(mode))} Theme`}</Text>
        </Button>
      )}
    </Box>
  );

  // The engine refuses a scroll to an element above the pane's top, which is all it tells of where
  // the body ends. A pane-height less a row above the body's end, the end marker goes above that
  // top once the last content row reaches the body's last: true while the footer takes two rows
  // and nothing is pinned below. One cell each: a box takes the clicks of what it lies over.
  const paneRows = size.bodyRows ?? 24;
  const marker = (key: string, gapAbove: number) => (
    <Box key={key} marginTop={gapAbove} width={1} height={1} flexShrink={0} />
  );
  const endMarkers = (
    <Box
      flexDirection="column"
      alignSelf="flex-end"
      width={1}
      height={1}
      flexShrink={0}
      marginTop={-(paneRows - 1)}
      marginBottom={paneRows - 2}
    >
      {marker(END_MARKER, 0)}
      {PAST_END_STEPS.map((rows, i) =>
        marker(pastEndMarker(rows), rows - (PAST_END_STEPS[i - 1] ?? 0) - 1),
      )}
    </Box>
  );

  // On the terminal the frame is as tall as the pane's window, so the header and footer stay put,
  // and a body taller than what is left between them is clipped and moved by the offset kept.
  // Elsewhere the surface sends no scroll for a tree that fits its window and offers nothing that
  // holds an element still while it scrolls a taller one, so the whole view scrolls, menu and all.
  const frame = (body: RenderElement, pinnedBelow?: RenderElement) =>
    followsHost ? (
      <Box flexDirection="column" width="100%">
        {menu}
        {pinnedBelow && <Box marginBottom={1}>{pinnedBelow}</Box>}
        {body}
      </Box>
    ) : (
      <Box
        flexDirection="column"
        width="100%"
        height={size.bodyRows}
        backgroundColor={P.background}
      >
        {tabs}
        <Box flexDirection="column" flexGrow={1} flexShrink={1} overflow="hidden">
          <Box flexDirection="column" flexShrink={0} marginTop={-offset}>
            {body}
            {endMarkers}
          </Box>
        </Box>
        {pinnedBelow && <Box flexShrink={0}>{pinnedBelow}</Box>}
        {footer}
      </Box>
    );

  return {
    ui: { ...ui, Button: PaletteButton },
    P,
    Text,
    frame,
    drawMarkdown,
    // The terminal's table has no `Svg`, so the union of tables does not type it.
    Svg: (ui as Partial<ElementTable<'desktop'>>).Svg ?? null,
    isTerminal: !followsHost,
    hasPressArea: surface === 'desktop',
    hasEnterControl: surface === 'desktop',
    current,
    viewDrawnFor: (picked) => shownView(picked, tabsShown),
    ...size,
  };
}

type ShownTabs = {
  readonly epicsShown: boolean;
  readonly recentShown: boolean;
  readonly graphShown: boolean;
  readonly reviewShown: boolean;
};

/** The view drawn for `chosen`: the graph gives way to the Epics tab, a list tab the settings hide to the other, and the review tab with nothing waiting on it to the Item tab. */
function shownView(
  chosen: View,
  { epicsShown, recentShown, graphShown, reviewShown }: ShownTabs,
): View {
  if (chosen === 'review' && !reviewShown) return 'item';
  const view = chosen === 'graph' && !graphShown ? 'list' : chosen;
  if (view === 'recent' && !recentShown) return 'list';
  if (view === 'list' && !epicsShown) return 'recent';
  return view;
}

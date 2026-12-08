import type { EngineInterface, RenderElement } from 'claude-code';

import { selectTab } from '../actions';
import type { ViewContext } from '../chrome';
import { pressAsk } from '../guide-ask';
import { nativeGuide } from './guide-native';
import type { GuideShown, GuideTab, Paragraph } from './guide-shown';
import { terminalGuide } from './guide-terminal';
import { RECENT_LIMIT } from '../../recent-work/index';

const ABOUT: readonly Paragraph[] = [
  [
    'Everything Claude does in Jira lands in this pane.',
    'Press a button here, or ask Claude in chat: most',
    'asks open the tab that does the work.',
  ],
];
const SIGN_IN: Paragraph = [
  'Sign in to the Atlassian server once: run /mcp,',
  'choose atlassian and follow its sign-in.',
];
const COMMANDS: GuideShown['commands'] = [
  ['/jira-view', 'open the pane'],
  ['/jira-show KEY-1', 'open a work item, fresh from Jira'],
  ['/jira-setup', 'set this repository up for Jira'],
  ['/jira-feedback', 'send feedback about this plugin'],
];
const GOOD_TO_KNOW: readonly Paragraph[] = [
  ['Lists start on this repo, and can widen to all repos.'],
  [
    'Archive hides a work item on one tab. Jira itself',
    'is untouched. Show archived work to see it, then',
    'press Unarchive to bring it back.',
  ],
  ['Hiding done work hides it on both lists, at every', 'level. Counts still include it.'],
  [
    'Ask sends its prompt to Claude, or puts it in the',
    'prompt box while Claude is still answering. Try',
    'puts one there for you to change its key and send.',
  ],
];

export async function drawGuide($: EngineInterface, ctx: ViewContext): Promise<RenderElement> {
  const shown: GuideShown = {
    about: ABOUT,
    signIn: SIGN_IN,
    tabs: tabsOf(ctx),
    commands: COMMANDS,
    goodToKnow: GOOD_TO_KNOW,
    onOpenView: (view) => void selectTab($, view),
    onPressAsk: (ask) => void pressAsk($, ask),
  };
  return ctx.isTerminal ? terminalGuide(ctx, shown) : nativeGuide(ctx, shown);
}

/** The tabs in the tab row's order, each line at most 54 columns so the terminal's indent of two still fits. */
function tabsOf({
  isTerminal,
  viewDrawnFor,
}: Pick<ViewContext, 'isTerminal' | 'viewDrawnFor'>): readonly GuideTab[] {
  const canOpen = (view: GuideTab['view']) => viewDrawnFor(view) === view;
  const tabs: readonly GuideTab[] = [
    {
      view: 'recent',
      lines: [
        `The latest ${RECENT_LIMIT} work items Claude touched.`,
        isTerminal
          ? 'Open, Refresh, View or Archive each one.'
          : 'Press one to view it, or Refresh or Archive it.',
      ],
      asks: [{ kind: 'send', text: 'show me my recent work' }],
      canOpen: canOpen('recent'),
    },
    {
      view: 'item',
      lines: [
        'A work item in full, with its comments and Jira',
        'link. Press Start with Claude and Claude assigns it to',
        'you, moves it to In Progress, does the work and',
        'publishes it.',
      ],
      asks: [
        { kind: 'fill', text: 'work on PROJ-123' },
        { kind: 'fill', text: 'show me PROJ-123' },
        { kind: 'fill', text: 'comment on PROJ-123 that it is fixed' },
      ],
      canOpen: canOpen('item'),
    },
    {
      view: 'list',
      lines: [
        'Epics with their work items and progress.',
        isTerminal
          ? 'Press Graph on one to see what blocks what.'
          : 'Press Blocking order on an open epic to list',
        ...(isTerminal ? [] : ['each work item under the one that blocks it.']),
      ],
      asks: [
        { kind: 'fill', text: 'how is PROJ-100 going?' },
        { kind: 'send', text: 'show me my recent epics' },
      ],
      canOpen: canOpen('list'),
    },
    {
      view: 'graph',
      lines: [
        "How an epic's work items block each other.",
        'Select one to see what blocks it and what it',
        'blocks.',
      ],
      asks: [],
      canOpen: canOpen('graph'),
    },
    {
      view: 'review',
      lines: [
        'Shows when Claude drafts something for you: a',
        'work item, a pull request description or a work',
        'summary. Publish or Approve writes it; Request',
        'changes sends your notes back to Claude.',
      ],
      asks: [
        { kind: 'fill', text: 'create a ticket for this bug' },
        { kind: 'fill', text: 'publish the changes for PROJ-123' },
      ],
      canOpen: canOpen('review'),
    },
    {
      view: 'settings',
      lines: [
        'Whether the pane opens at start, which tabs',
        'show, and whether Claude waits for your',
        'approval of a pull request or work summary.',
      ],
      asks: [],
      canOpen: canOpen('settings'),
    },
    {
      view: 'feedback',
      lines: ['Tell Atlassian what works, is broken or is', 'missing. Only you send it.'],
      asks: [{ kind: 'send', text: 'send feedback about the Jira plugin' }],
      canOpen: canOpen('feedback'),
    },
    {
      view: 'setup',
      lines: [
        'Set this repository up step by step: an',
        'AGENTS.md block so Claude reaches for Jira, the',
        'default space for new work items, and the',
        'templates in force.',
      ],
      asks: [
        { kind: 'send', text: 'set up this repo' },
        { kind: 'send', text: 'add a bug template for this repo' },
      ],
      canOpen: canOpen('setup'),
    },
  ];
  // Off the terminal a tab the surface or the settings leave out is not listed; the Draft is, as what shows once something waits.
  if (isTerminal) return tabs;
  return tabs.filter((tab) => tab.canOpen || tab.view === 'review');
}

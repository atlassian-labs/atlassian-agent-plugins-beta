import { atom, read, update } from 'claude-code';
import type { EngineInterface, RenderElement } from 'claude-code';

import { runPaneAction } from '../../analytics/index';
import { age } from '../age';
import type { ViewContext } from '../chrome';
import { firstLine } from '../../message';
import { DEFAULT_VIEW, NO_ITEM, VIEW_NAME } from '../shared';
import { goBack, viewItem } from '../show-item';
import { isSameReference } from '../../store/index';
import type {
  BackStep,
  EpicRow,
  ItemChildren,
  ItemComment,
  ItemView,
  ShownItem,
  SiteChoice,
  WorkOn,
} from '../../types';
import { isWorkingOn, pressWorkOn, readWorkOn } from '../workon';
import { nativeItem, nativeNoItem } from './item-native';
import type { ItemShown } from './item-shown';
import { terminalItem, terminalNoItem } from './item-terminal';
import { drawSiteChoice } from './site-choice';
import { isAboveEpic } from '../../recent-work/index';

const epics = atom({ plugin: 'jira', key: 'epics' } as const, [] as EpicRow[]);
const itemView = atom({ plugin: 'jira', key: 'item' } as const, NO_ITEM);
const siteChoice = atom({ plugin: 'jira', key: 'siteChoice' } as const, null as SiteChoice | null);
const itemComments = atom({ plugin: 'jira', key: 'itemComments' } as const, false);
const itemTrail = atom({ plugin: 'jira', key: 'itemTrail' } as const, [] as BackStep[]);
const itemChildren = atom(
  { plugin: 'jira', key: 'itemChildren' } as const,
  null as ItemChildren | null,
);

/** What the view draws of the store's last answer: the item, where it holds one, and what to say of the read. */
type Answered = {
  item: ShownItem | undefined;
  comments: readonly ItemComment[];
  /** When the item was last read in full; absent for a summary. */
  readAt: string | undefined;
  notices: readonly string[];
};

export async function drawItem($: EngineInterface, ctx: ViewContext): Promise<RenderElement> {
  const now = Date.now();

  const choice = await read($, siteChoice);
  if (choice !== null) return drawSiteChoice($, ctx, choice);
  const held = await read($, itemView);
  const { reference } = held;
  const back = { label: await backLabel($, ctx), onPress: () => void goBack($) };

  if (reference === null)
    return ctx.isTerminal ? terminalNoItem(ctx, back) : nativeNoItem(ctx, back);

  const { key } = reference;
  const pending = await readWorkOn($);
  const isWorking = await isWorkingOn($, key);
  const answered = answeredOf(held, now);
  const listed = await read($, itemChildren);
  const children =
    listed !== null && isSameReference(listed.parent, reference) ? listed : undefined;
  const isReading = held.read !== 'idle' || children?.read.kind === 'running';
  const readAgo = answered.readAt === undefined ? '' : `read ${age(answered.readAt, now)} ago`;
  const offersWorkOn =
    isWorking ||
    pending !== null ||
    answered.item === undefined ||
    !isAboveEpic(answered.item.type);
  const shown: ItemShown = {
    key,
    item: answered.item,
    notices: [
      ...answered.notices,
      ...missedChangeNotices(held, key),
      ...childrenNotices(children),
    ].map((notice) => (
      <ctx.Text color={ctx.P.warning} wrap="wrap">
        {notice}
      </ctx.Text>
    )),
    stamp: isReading ? 'reading from Jira...' : readAgo,
    workOn: offersWorkOn
      ? {
          label: isWorking ? `Claude is working on ${key}` : workOnLabel(pending),
          isBusy: isWorking || pending?.stage === 'sending',
          onPress: () => void pressWorkOn($, key),
        }
      : undefined,
    refresh: {
      label: isReading ? 'Reading...' : 'Refresh',
      isReading,
      onPress: () => {
        if (!isReading) void viewItem($, reference);
      },
    },
    comments: {
      held: answered.comments,
      isOpen: await read($, itemComments),
      onToggle: () => {
        if (answered.comments.length === 0) return;
        void runPaneAction($, 'commentsToggled', async () => {
          await update($, itemComments, (cur) => !cur);
        });
      },
    },
    back,
    children,
    epicKey: (await read($, epics)).find(
      (row) => row.key === key || row.children.some((child) => child.key === key),
    )?.key,
    now,
  };

  return ctx.isTerminal ? terminalItem($, ctx, shown) : nativeItem($, ctx, shown);
}

/** Names where Back returns to: the item before, else the view drawn for the one kept, or for the pane's first. */
async function backLabel($: EngineInterface, ctx: ViewContext): Promise<string> {
  const step = (await read($, itemTrail)).at(-1);
  if (step?.kind === 'item') return `← ${step.reference.key}`;
  return `← ${VIEW_NAME[ctx.viewDrawnFor(step?.view ?? DEFAULT_VIEW)]}`;
}

function answeredOf({ answer }: ItemView, now: number): Answered {
  const none = { item: undefined, comments: [], readAt: undefined };
  if (answer === null) return { ...none, notices: [] };
  if (answer.kind === 'found') {
    const { item, recentComments: comments } = answer;
    return { item, comments, readAt: item.detailSyncedAt, notices: [] };
  }
  if (answer.kind === 'gone') {
    return { ...none, notices: ['Not in Jira, or the signed-in account may not see it.'] };
  }
  const failed = `Jira could not be read: ${firstLine(answer.message)}`;
  const { stored } = answer;
  if (stored === undefined) return { ...none, notices: [failed] };
  if (stored.detail === 'summary') {
    const notices = [failed, 'Showing the stored summary: this item has not been read in full.'];
    return { item: stored, comments: [], readAt: undefined, notices };
  }
  return {
    item: stored,
    comments: [],
    readAt: stored.detailSyncedAt,
    notices: [
      failed,
      `Showing the stored copy, last read in full ${age(stored.detailSyncedAt, now)} ago.`,
    ],
  };
}

function missedChangeNotices({ missedChange }: ItemView, key: string): string[] {
  if (missedChange === null) return [];
  const changed = `${key} has changed since it was read.`;
  if (missedChange.kind === 'unread') return [`${changed} Refresh to read it again.`];
  const failure = firstLine(missedChange.message);
  return [`${changed} Refresh to try again, the read after the change failed: ${failure}`];
}

function childrenNotices(children: ItemChildren | undefined): string[] {
  if (children?.read.kind !== 'failed') return [];
  const failed = `Its children could not be read from Jira: ${firstLine(children.read.message)}`;
  return children.rows.length === 0 ? [failed] : [failed, 'Showing the stored children.'];
}

/** The Start with Claude button's label: the press to make, or the one already sent or queued. */
function workOnLabel(pending: WorkOn | null): string {
  if (pending === null) return 'Start with Claude';
  if (pending.stage === 'sending') return 'Sending...';
  return `Queued ${pending.key} - cancel`;
}

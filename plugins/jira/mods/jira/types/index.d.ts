export type Filter = 'codebase' | 'all';

/** Which view the pane draws: the recent work, the epics list (the Epics tab), one epic's graph, one work item, the review that waits on the user, the settings, the guide, the feedback form, or the repository's setup. */
export type View =
  'recent' | 'list' | 'graph' | 'item' | 'review' | 'settings' | 'guide' | 'feedback' | 'setup';

/** Where Back in the item view returns to: a view of the pane, or the item shown before. */
export type BackStep =
  { kind: 'view'; view: Exclude<View, 'item' | 'review'> } | { kind: 'item'; reference: Reference };

/** The order an open epic lists its children in: the list's own, or each under what blocks it. */
export type ChildOrder = 'listed' | 'blocking';

/** The colour mode the pane draws in, chosen by its toggle; kept in the plugin store. */
export type Theme = 'light' | 'dark';

export type ListNotice = { text: string; failed: boolean };

/** The pane's on/off settings, by the name each is reported under. */
export type SettingName =
  'openAtStart' | 'showEpicsTab' | 'showRecentWorkTab' | 'reviewPullRequest' | 'reviewComment';

/** Why a setting could not be read or changed, and which one. */
export type SettingsNotice = { setting: SettingName; text: string };

/** What kind of feedback a ticket is filed as. */
export type FeedbackType = 'bug' | 'comment' | 'suggestion' | 'question';

/** The feedback form: what the person has entered, and how the last send went. */
export type FeedbackForm = {
  /** The feedback itself, as its field of several lines was last drawn with it. */
  text: string;
  type: FeedbackType;
  /** The thumb pressed: up is positive, down is negative; null until one is. */
  sentiment: 'positive' | 'negative' | null;
  /** Whether Atlassian may contact the person about this feedback: a send then carries their name, email and account id. */
  canContact: boolean;
  isSending: boolean;
  /** What the last send did or why it failed; null until one says something. */
  notice: ListNotice | null;
};

/** Which date a list orders its rows by, newest first; the footer's Sort control picks one. */
export type SortBy = 'updated' | 'viewed';

/** Subsets of the store's model types, which this contract cannot import: what the store answers is held as it is. */
export type Reference = { siteUrl: string; key: string };
export type Named = { name: string };
export type Status = { name: string; category: 'new' | 'indeterminate' | 'done' };
export type WorkType = { name: string; hierarchyLevel: number };
export type Person = { displayName: string };
export type RichText = { format: 'markdown' | 'html'; text: string };
/** `item` is the work item at the link's other end, and `status` that item's. */
export type ItemLink = {
  relation: string;
  direction: 'inward' | 'outward';
  item: Reference;
  status: Status;
};

/** A row's assignee, as the signed-in account or another, by display name. */
export type Assignee = { is: 'me' | 'other'; name: string } | { is: 'none' };

/** A stored work item as a list draws it. */
export type Row = Reference & {
  summary: string;
  type: WorkType;
  status: Status;
  assignee: Assignee;
  /** Jira's `updated`. */
  updatedAt: string;
  /** When a session last touched the item, in the repositories listed; absent where none did. */
  touchedAt?: string;
};

export type ChildRow = Row & {
  detail: 'summary' | 'full';
  /** Keys of the items this child is blocked by; absent where its links are not stored. */
  blockedBy?: string[];
  /** Present once the epic's detail is loaded, where the child is stored in full. */
  subtasks?: Row[];
};

export type EpicRow = Row & {
  children: ChildRow[];
  /** True once the user archived the epic; the list leaves it out unless asked. */
  isArchived: boolean;
};

export type RecentRow = Row & {
  /** Present where the item has been read in full and its sub-tasks were asked for. */
  subtasks?: Row[];
  /** True once the user archived the item; the list leaves it out unless asked. */
  isArchived: boolean;
};

export type RecentGroup = {
  siteUrl: string;
  projectKey: string;
  items: RecentRow[];
};

/** A session's touch of a work item in one repository, kept in the plugin store. */
export type Touch = Reference & {
  codebase: string;
  touchedAt: string;
};

/** A work item the user archived on one list tab, kept in the plugin store. */
export type Archived = Reference & {
  list: 'epics' | 'recent';
};

export type ItemHeader = Reference & {
  summary: string;
  type: WorkType;
  status: Status;
  priority?: Named;
  parent?: Reference;
  assignee?: Person;
  /** Absent where only a write's answer, which carries no links, has been stored. */
  links?: readonly ItemLink[];
  updatedAt: string;
};

/** A stored work item as the item view draws it. */
export type ShownItem = ItemSummary | FullItem;

export type ItemSummary = ItemHeader & { detail: 'summary' };

export type FullItem = ItemHeader & {
  detail: 'full';
  /** When the item was last read in full from Jira. */
  detailSyncedAt: string;
  description?: RichText;
  resolution?: Named;
  reporter?: Person;
  labels: readonly string[];
  components: readonly Named[];
  fixVersions: readonly Named[];
  /** Date only, `YYYY-MM-DD`. */
  dueDate?: string;
  createdAt: string;
  commentTotal: number;
};

export type ItemComment = {
  id: string;
  author?: Person;
  body: RichText;
  createdAt: string;
};

/** What the store's `open` answered, as far as the item view draws it. */
export type ItemAnswer =
  | { kind: 'found'; item: FullItem; recentComments: readonly ItemComment[] }
  | { kind: 'gone' }
  /** `stored` is the copy the store still holds. */
  | { kind: 'unavailable'; message: string; stored?: ShownItem };

/** The one work item the item pane shows, and how its read stands. */
export type ItemView = {
  /** The item asked for; null until one is selected. */
  reference: Reference | null;
  /** What the store last answered for `reference`; kept through a refresh, null until a first read lands. */
  answer: ItemAnswer | null;
  /** `overtaken` is a read running that a change to the item has overtaken: one more read follows it. */
  read: 'idle' | 'running' | 'overtaken';
  /** A change to the item that `answer` does not show; null where it shows every one. */
  missedChange: MissedChange | null;
};

/** Why `answer` lacks a change: the Item view was not on show to read it again, or that read failed. */
export type MissedChange = { kind: 'unread' } | { kind: 'unreadable'; message: string };

/** A stored child as the Item tab lists it. */
export type ItemChild = Reference & {
  summary: string;
  type: WorkType;
  status: Status;
  /** Jira's `updated`. */
  updatedAt: string;
};

/** The children the Item tab lists under an item above epic level, and how their read from Jira stands. */
export type ItemChildren = {
  parent: Reference;
  /** Last updated first. */
  rows: ItemChild[];
  /** `failed` says why the last read did not land: `rows` are then the ones stored before it. */
  read: { kind: 'running' } | { kind: 'idle' } | { kind: 'failed'; message: string };
};

/**
 * A Start with Claude press the pane is holding: `queued` waits for the running turn to end, `sending`
 * is being submitted. Null when nothing is pending.
 */
export type WorkOn = { key: string; stage: 'queued' | 'sending' };

/** How the main loop's turn ended: whether the person stopped it. */
export type TurnEnding = { isAborted: boolean };

/** What the pane has to tell the agent of a review, and of a site the user chose; null where it has nothing. */
export type HeldMessages = { draft: string | null; site: string | null };

/** What follows a site chosen in the pane: telling the agent the call to make then, every input named, or nothing. */
export type SiteFollowUp = { kind: 'tell-agent'; nextCall: string } | { kind: 'nothing' };

/** What a site is chosen for, by key: a project's, to read its configuration, then tell the agent the call to make; a work item's, to show it. */
export type SiteChosenFor =
  | { subject: 'project'; key: string; nextCall: string }
  | { subject: 'work-item'; key: string; onChosen: SiteFollowUp };

/** The site the user asked for: the one typed in the field, or an offered one pressed. */
export type AskedSite = { kind: 'typed' } | { kind: 'offered'; siteUrl: string };

/** The work item or project whose site the user is choosing on the Item tab. */
export type SiteChoice = SiteChosenFor & {
  siteUrls: readonly string[];
  /** Why the signed-in account's sites are not among `siteUrls`; null where they are, or were not asked for. */
  unlistedNotice: string | null;
  /** What the field for another site is drawn holding. */
  text: string;
  /** How reading the site asked for stands. */
  lookup:
    | { kind: 'idle' }
    | { kind: 'resolving'; asked: AskedSite }
    | { kind: 'refused'; asked: AskedSite; notice: string };
};

/** A new work item as create_work_item checked it: what Publish in the pane creates. */
export type HeldDraft = {
  siteUrl: string;
  projectKey: string;
  workType: string;
  summary: string;
  /** Markdown. */
  description: string;
  parentKey?: string;
  /** Each field by its Jira name to its value, or to its values. */
  fields: Readonly<Record<string, string | readonly string[]>>;
  /** The blocking links Publish makes once the item is created; null where there are none. */
  blocking: HeldBlocking | null;
};

export type HeldBlocking = {
  /** The site's blocking link type, by name. */
  linkTypeName: string;
  links: readonly HeldBlockingLink[];
};

/** An existing work item the new one is blocked by or blocks. */
export type HeldBlockingLink = {
  key: string;
  relation: 'blocked-by' | 'blocks';
  /** The item's status name when the draft was checked. */
  status: string;
};

/** Text a tool laid out, which the review tab shows for the user to approve or send back with changes. */
export type TextReview = {
  /** What the text is, such as `pull request description for PROJ-123`. */
  subject: string;
  /** What the user is asked. */
  question: string;
  /** What the view menu calls the review tab while the text waits, such as `Pull Request (Draft)`. */
  tabName: string;
  /** Markdown, as it would be published. */
  text: string;
  /** The tool that laid the text out. */
  tool: string;
  /** The call that lays the text out again with the user's changes, every input named. */
  redraft: string;
  /** What Approve does: tell the agent the user approved, post the text as a work summary, or raise the pull request with it as the description. */
  approve:
    | { kind: 'tell' }
    | { kind: 'post'; summary: HeldSummary }
    | { kind: 'raise'; pullRequest: HeldPullRequest };
  /** What the field for requested changes holds. */
  changes: string;
  stage: 'reviewing' | 'publishing';
};

/** A pull request as open_pull_request checked it: the Bitbucket repository and branches Approve raises it on. */
export type HeldPullRequest = {
  /** The work item the pull request is for. */
  key: string;
  siteUrl: string;
  /** Jira's numeric id of the work item. */
  itemId: string;
  workspace: string;
  repository: string;
  title: string;
  sourceBranch: string;
  /** Null where Bitbucket raises it against the repository's main branch. */
  targetBranch: string | null;
};

/** A work summary as post_work_summary checked it: the item Approve posts it to, and the move after. */
export type HeldSummary = {
  siteUrl: string;
  key: string;
  /** Jira's numeric id of the work item. */
  itemId: string;
  /** The item's status before the post. */
  status: string;
  move: SummaryMove;
};

/** The move after a work summary is posted, or why the item stays where it is. */
export type SummaryMove =
  | { kind: 'transition'; transitionId: string; to: string }
  | { kind: 'stay'; reason: 'no-pull-request' | 'in-review' | 'no-review-status' };

/** A draft the review tab shows for the user to publish or send back with changes. */
export type DraftReview = {
  draft: HeldDraft;
  /** The call that drafts the item again, every input named. */
  redraft: string;
  /** What the field for requested changes holds. */
  changes: string;
  /** `redrafting` once the user asked for changes: the draft stays on show until the agent's next one replaces it. */
  stage: 'reviewing' | 'publishing' | 'redrafting';
};

/** A repository setup step; `setup/steps.ts` lists them in order and is checked against this. */
export type SetupStepName = 'agents-md' | 'space';

export type SetupStateKind =
  'not-run' | 'declined' | 'adopted' | 'incomplete' | 'drifted' | 'outdated' | 'complete';

/** One setup step, as the setup status reads it. */
export type SetupStepView = { step: SetupStepName } & (
  | { state: 'pending' }
  | { state: 'skipped' }
  | { state: 'done'; value: string | null; file: 'present' | 'missing' }
);

/** What the Setup tab last read: nothing yet, a session outside git, or the repository's setup. */
export type SetupTabRead =
  | { kind: 'unread' }
  | { kind: 'outside' }
  | {
      kind: 'repository';
      name: string;
      state: SetupStateKind;
      detectedSpace: string | null;
      steps: SetupStepView[];
      templates: SetupTabTemplates;
    };

/** One template in force, as the Setup tab lists it. */
export type SetupTabTemplate = {
  kind: 'work-item' | 'comment' | 'pull-request';
  name: string;
  source: 'repo' | 'built-in';
};

/** The templates in force, or why they could not be read. */
export type SetupTabTemplates =
  { kind: 'read'; templates: SetupTabTemplate[] } | { kind: 'failed'; message: string };

/** What the Setup tab's last action left to show: nothing, a notice, or a change before it is written. */
export type SetupTabOutcome =
  | { kind: 'none' }
  | { kind: 'notice'; text: string }
  | { kind: 'preview'; path: string; text: string; placement: 'append' | 'replace' };

export type SetupTab = {
  read: SetupTabRead;
  busy: boolean;
  outcome: SetupTabOutcome;
};

declare module 'claude-code' {
  interface PluginState {
    // The quoted name is rewritten when a release renames the plugin (`assemble`); keep it quoted, and the only one here.
    // prettier-ignore
    'jira': {
      epics: EpicRow[];
      /** The recent work, by project. */
      recent: RecentGroup[];
      /** Keys of the projects whose items the Recent work tab hides. */
      collapsedProjects: string[];
      /** The key of the recent item whose actions the tab shows. */
      openRecent: string | null;
      /** Whether the tab shown is the person's choice, kept or pressed, and not the pane's first pick. */
      tabPicked: boolean;
      codebase: string;
      filter: Filter;
      /** The view the pane shows; the tab row switches it. */
      view: View;
      /** How far the body is scrolled, and for which view: the offset counts only while `view` is the one showing. */
      scroll: { view: View; offset: number };
      /** The colour mode; the toggle in the tab row switches it. */
      theme: Theme;
      /** Whether the pane opens by itself at session start. Off by default. */
      openAtStart: boolean;
      /** Whether the Epics tab (the epics list) is shown. On by default. */
      showEpicsTab: boolean;
      /** Whether the Recent work tab is shown. On by default. */
      showRecentWorkTab: boolean;
      /** Whether the user approves a pull request description before the agent raises the pull request. On by default. */
      reviewPullRequest: boolean;
      /** Whether the user approves a work summary before it is posted to the work item. On by default. */
      reviewComment: boolean;
      /** Why the last read or change of a setting was refused or failed; null once a change goes through. */
      settingsNotice: SettingsNotice | null;
      /** Whether the signed-in account has the early access feature gate. Off until the Settings tab reads it. */
      isEarlyAccess: boolean;
      expanded: string | null;
      /** Whether the list includes the archived epics. Off until asked. */
      showArchived: boolean;
      /** Whether the lists leave out rows whose status is done, at every level; kept in the plugin store. Off until asked. */
      hideDone: boolean;
      /** The date the Epics tab orders its epics and their children by; kept in the plugin store, apart from the Recent work tab's. */
      epicSort: SortBy;
      /** The date the Recent work tab orders each project's items by; kept in the plugin store, apart from the Epics tab's. */
      recentSort: SortBy;
      /** The key of the element the pane's focus ring last moved onto; null before any move, or off the plugin's elements. */
      ring: string | null;
      /** Counts the changes to the rows made while the focus ring was on a footer button; part of those buttons' keys. */
      rowsEpoch: number;
      /** What the last Archive or Unarchive did or why it failed; null until one runs and once a success has been on show five seconds. A failure stays until the next. */
      listNotice: ListNotice | null;
      /** Keys of the stories whose sub-tasks the list shows. */
      expandedStories: string[];
      /** The keys of the epics whose children an expand has read from Jira this session. */
      epicsReadOnExpand: string[];
      /** The key of the child row whose Open and action rows the Epics tab shows; null when none. */
      openChild: string | null;
      isLoading: boolean;
      busyKey: string | null;
      lastError: string | null;
      lastListedAt: string | null;
      /** The epic the graph pane draws; null until a Graph press. */
      graphEpic: string | null;
      /** The node selected in the graph pane. */
      selected: string | null;
      /** The work item the item pane shows. */
      item: ItemView;
      /** The children last listed on the Item tab, kept while an item below their parent is shown; null until an item above epic level is. */
      itemChildren: ItemChildren | null;
      /** The steps Back in the item view takes, the next one last. */
      itemTrail: BackStep[];
      /** The order an open epic lists its children in, off the terminal. */
      childOrder: ChildOrder;
      /** The site choice the Item tab draws in place of an item; null when none is pending. */
      siteChoice: SiteChoice | null;
      /** The site choice's field's text as last typed. */
      siteTyped: string;
      /** The draft the review tab draws; null when none waits. */
      draftReview: DraftReview | null;
      /** The text the review tab draws for approval where no draft waits; null when none does. */
      textReview: TextReview | null;
      /** What the pane has to tell the agent, held while a turn runs. */
      heldMessages: HeldMessages;
      /** Whether the item pane shows the comment thread. */
      itemComments: boolean;
      /** The Start with Claude press waiting to be sent, or being sent; null when none. */
      workOn: WorkOn | null;
      /** The key of the item the running turn was started on by Start with Claude; null when none was. */
      workingOn: string | null;
      /** Whether the main loop is in a turn, as `turn.start` and `turn.complete` last said. */
      isTurnRunning: boolean;
      /** The feedback form the Feedback tab draws. */
      feedback: FeedbackForm;
      /** The feedback field's text as last typed. */
      feedbackTyped: string;
      /** Whether setup was offered in this session; it is offered at most once. */
      setupOffered: boolean;
      /** The Setup tab's last read and what it is doing. */
      setupTab: SetupTab;
    };
  }
}

import type { FeedbackType, SettingName, Theme } from '../types';

/** One thing the plugin reports. Every value is one of a fixed set of words, a number, a numeric id or a pull request's ARI: nothing a person typed. */
export type AnalyticsEvent =
  | { kind: 'session-started'; startedAt: number }
  | { kind: 'skill-accessed'; skillName: 'jira-workflows'; invocationSource: SkillInvocationSource }
  | {
      kind: 'tool-completed';
      toolName: ToolName;
      /** `crashed` where the tool threw and so answered no outcome. */
      outcome: 'done' | 'decide' | 'refused' | 'unavailable' | 'crashed';
      /** The refusal's reason or the unavailable cause. */
      reason?: 'not-found' | 'forbidden' | 'invalid' | 'conflict' | 'connector' | 'dependency';
      durationMs: number;
    }
  | {
      kind: 'result-generated';
      source: 'tool' | 'view';
      name: ResultTool | ResultView;
      /** Jira's numeric id of the work item read, where the result is one item. */
      jiraIssueId?: string;
    }
  | {
      kind: 'result-adopted';
      action: ResultAction;
      /** Jira's numeric id of the work item written, or the one a pull request is for. */
      jiraIssueId: string;
      pullRequestResourceAri?: string;
    }
  | {
      kind: 'result-actioned';
      action: PaneAction;
      outcome: ActionOutcome;
      durationMs: number;
    }
  | { kind: 'feedback-submitted'; result: 'up' | 'down'; feedbackType: FeedbackType }
  | { kind: 'pane-opened'; openSource: PaneOpenSource; firstOpen: boolean; paneTab: PaneTab }
  | { kind: 'pane-tab-selected'; paneTab: PaneTab }
  | {
      kind: 'pane-setting-changed';
      settingName: SettingName | 'theme';
      settingValue: 'on' | 'off' | Theme;
    };

/** Every tool the plugin registers. Add a new tool's name here and to the values the events' `toolName` and `resultName` are registered with. */
export type ToolName =
  | 'claim_item'
  | 'create_template'
  | 'create_work_item'
  | 'list_recent_epics'
  | 'list_recent_items'
  | 'list_templates'
  | 'open_feedback_form'
  | 'open_guide'
  | 'open_pull_request'
  | 'post_work_summary'
  | 'set_up_repository'
  | 'show_item'
  | 'show_project'
  | 'show_template';

/** The tools whose `done` answer is not a result the plugin generated. */
export const UNCOUNTED_TOOLS = [
  'open_guide',
  'open_feedback_form',
] as const satisfies readonly ToolName[];

/** A tool whose `done` answer is a result the plugin generated. */
export type ResultTool = Exclude<ToolName, (typeof UNCOUNTED_TOOLS)[number]>;

/** A read of Jira a press in the pane makes. */
export type ResultView = 'item' | 'epicChildren';

export type SkillInvocationSource = 'agentTool' | 'userSlashCommand';

export type PaneOpenSource = 'command' | 'command-with-key' | 'session-start' | 'tool';

export type PaneTab =
  'recent' | 'epics' | 'graph' | 'item' | 'settings' | 'guide' | 'feedback' | 'setup';

/** A press in the pane other than a tab or a setting, which have events of their own. */
export type PaneAction =
  | 'itemViewed'
  | 'backPressed'
  | 'itemRefreshed'
  | 'listRefreshed'
  | 'filterChanged'
  | 'sortChanged'
  | 'hideDoneToggled'
  | 'showArchivedToggled'
  | 'itemArchived'
  | 'itemUnarchived'
  | 'rowToggled'
  | 'childOrderChanged'
  | 'commentsToggled'
  | 'graphOpened'
  | 'graphClosed'
  | 'graphNodeSelected'
  | 'workOnSent'
  | 'workOnQueued'
  | 'workOnCancelled'
  | 'guideAskSent'
  | 'guideAskFilled'
  | 'draftPublished'
  | 'draftChangesRequested'
  | 'draftCancelled'
  | 'textApproved'
  | 'textChangesRequested'
  | 'feedbackSent'
  | 'siteChosen'
  | 'siteChoiceCancelled'
  | 'setupBegun'
  | 'setupStepApplied'
  | 'setupStepSkipped'
  | 'setupPreviewShown'
  | 'setupPreviewClosed'
  | 'setupRefreshed'
  | 'setupSpaceAsked'
  | 'setupTemplateAsked';

export type ActionOutcome = 'done' | 'failed';

/** A write that landed. */
export type ResultAction =
  | 'workItemClaimed'
  | 'workItemTransitioned'
  | 'workItemCreated'
  | 'workItemLinked'
  | 'commentPosted'
  | 'pullRequestOpened'
  | 'pullRequestUpdated'
  | 'pullRequestDescriptionPrepared';

export interface EventParts {
  eventName: string;
  actionSubject: string;
  action: string;
  /** What the event adds to the shared attributes. */
  attributes: Readonly<Record<string, string | number | Readonly<Record<string, string>>>>;
}

export function eventParts(event: AnalyticsEvent): EventParts {
  switch (event.kind) {
    case 'session-started':
      return {
        eventName: 'aiInteraction initiated',
        actionSubject: 'aiInteraction',
        action: 'initiated',
        attributes: {
          proactiveGeneratedAI: 0,
          sessionStartedTimestamp: event.startedAt,
        },
      };
    case 'skill-accessed':
      return {
        eventName: 'aiSessionSkill accessed',
        actionSubject: 'aiSessionSkill',
        action: 'accessed',
        attributes: { skillName: event.skillName, skillInvocationSource: event.invocationSource },
      };
    case 'tool-completed':
      return {
        eventName: 'aiSessionTool completed',
        actionSubject: 'aiSessionTool',
        action: 'completed',
        attributes: {
          toolName: event.toolName,
          toolOutcome: event.outcome,
          ...(event.reason === undefined ? {} : { outcomeReason: event.reason }),
          durationMs: event.durationMs,
        },
      };
    case 'result-generated':
      return {
        eventName: 'aiResult generated',
        actionSubject: 'aiResult',
        action: 'generated',
        attributes: {
          resultSource: event.source,
          resultName: event.name,
          ...(event.jiraIssueId === undefined ? {} : { jiraIssueId: event.jiraIssueId }),
        },
      };
    case 'result-adopted':
      return {
        eventName: 'aiResult adopted',
        actionSubject: 'aiResult',
        action: 'adopted',
        attributes: {
          aiResultAction: event.action,
          artefactsCreated: {
            jiraIssueId: event.jiraIssueId,
            ...(event.pullRequestResourceAri === undefined
              ? {}
              : { pullRequestResourceAri: event.pullRequestResourceAri }),
          },
        },
      };
    case 'result-actioned':
      return {
        eventName: 'aiResult actioned',
        actionSubject: 'aiResult',
        action: 'actioned',
        attributes: {
          aiResultAction: event.action,
          actionOutcome: event.outcome,
          durationMs: event.durationMs,
        },
      };
    case 'feedback-submitted':
      return {
        eventName: 'aiFeedback submitted',
        actionSubject: 'aiFeedback',
        action: 'submitted',
        attributes: { aiFeedbackResult: event.result, feedbackType: event.feedbackType },
      };
    case 'pane-opened':
      return {
        eventName: 'aiPane opened',
        actionSubject: 'aiPane',
        action: 'opened',
        attributes: {
          openSource: event.openSource,
          firstOpen: event.firstOpen ? 1 : 0,
          paneTab: event.paneTab,
        },
      };
    case 'pane-tab-selected':
      return {
        eventName: 'aiPane tab selected',
        actionSubject: 'aiPane',
        action: 'tabSelected',
        attributes: { paneTab: event.paneTab },
      };
    case 'pane-setting-changed':
      return {
        eventName: 'aiPane setting changed',
        actionSubject: 'aiPane',
        action: 'settingChanged',
        attributes: { settingName: event.settingName, settingValue: event.settingValue },
      };
  }
}

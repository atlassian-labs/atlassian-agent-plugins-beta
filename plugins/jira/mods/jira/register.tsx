import type { EngineInterface, Register } from 'claude-code';

import {
  commitTypedFeedbackText,
  commitTypedSiteText,
  drawPane,
  markTurnRunning,
  openFeedbackForm,
  openPaneFrom,
  PANE,
  reloadSetupTabIfShown,
  refreshList,
  rememberRing,
  scrollBody,
  showTab,
  sendHeld,
  sendHeldMessages,
  showGuideOnFirstOpen,
  startPane,
} from './pane/index';
import {
  answerClaimItem,
  answerCreateTemplate,
  answerCreateWorkItem,
  answerListRecentEpics,
  answerListRecentItems,
  answerListTemplates,
  answerOpenFeedbackForm,
  answerOpenGuide,
  answerPostWorkSummary,
  answerOpenPullRequest,
  answerSetUpRepository,
  answerShowItem,
  answerShowProject,
  answerShowTemplate,
  CLAIM_ITEM,
  CREATE_TEMPLATE,
  CREATE_WORK_ITEM,
  isOwnTool,
  LIST_RECENT_EPICS,
  LIST_RECENT_ITEMS,
  LIST_TEMPLATES,
  OPEN_FEEDBACK_FORM,
  OPEN_GUIDE,
  outcomeReply,
  POST_WORK_SUMMARY,
  OPEN_PULL_REQUEST,
  SET_UP_REPOSITORY,
  SHOW_ITEM,
  SHOW_PROJECT,
  SHOW_TEMPLATE,
  showItemByCommand,
  type ToolSpec,
} from './tools/index';
import { notePrompt, reportSessionStart, reportSkillAccess } from './analytics/index';
import { feedStoreFromAgentCall, siteUrlOfCall } from './connector-hooks/index';
import { messageOf } from './message';
import { MCP_TOOL, STORE_FEEDING_TOOL, sweepExpiredWorkItems } from './store/index';

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    void sweepExpiredWorkItems($);
    reportSessionStart($, e.cwd);
    await $.command.register({
      name: 'jira-view',
      description: 'Show the Jira work this repo has touched, in a pane',
    });
    await $.command.register({
      name: 'jira-show',
      description: 'Show one Jira work item in the Jira pane, read fresh from Jira',
      argumentHint: 'KEY-1',
    });
    await registerTool(
      $,
      SHOW_ITEM.spec,
      'the agent cannot open the Jira pane on a work item. /jira-show KEY-1 still does',
    );
    await registerTool(
      $,
      CLAIM_ITEM.spec,
      "the agent cannot claim a work item through the plugin. The Atlassian connector's own tools still assign and transition one",
    );
    await registerTool(
      $,
      LIST_RECENT_ITEMS.spec,
      "the agent cannot list the user's recent work. The Jira pane's Recent work tab still does",
    );
    await registerTool(
      $,
      LIST_RECENT_EPICS.spec,
      "the agent cannot list the user's recent epics. The Jira pane's Epics tab still does",
    );
    await registerTool(
      $,
      OPEN_FEEDBACK_FORM.spec,
      'the agent cannot open the feedback form. /jira-feedback still does',
    );
    await registerTool(
      $,
      OPEN_GUIDE.spec,
      'the agent cannot open the Guide. /jira-view still does',
    );
    await registerTool(
      $,
      SHOW_PROJECT.spec,
      "the agent cannot show a project's work types. The Atlassian connector's own tools still read them",
    );
    await registerTool($, LIST_TEMPLATES.spec, 'the agent cannot list the templates in force');
    await registerTool($, SHOW_TEMPLATE.spec, 'the agent cannot show a template');
    await registerTool($, CREATE_TEMPLATE.spec, 'the agent cannot create a template');
    await registerTool(
      $,
      CREATE_WORK_ITEM.spec,
      "the agent cannot create a work item through the plugin. The Atlassian connector's createJiraIssue still does",
    );
    await registerTool(
      $,
      OPEN_PULL_REQUEST.spec,
      'the agent cannot lay a pull request description out from its template',
    );
    await registerTool(
      $,
      POST_WORK_SUMMARY.spec,
      "the agent cannot post a work summary through the plugin. The Atlassian connector's own tools still comment and transition",
    );
    await registerTool(
      $,
      SET_UP_REPOSITORY.spec,
      'the agent cannot set the repository up. /jira-setup still does',
    );
    await $.command.register({
      name: 'jira-setup',
      description: 'Set this repository up for Jira workflows, step by step in the Jira pane',
    });
    await $.command.register({
      name: 'jira-feedback',
      description: 'Send feedback about the Jira plugin to Atlassian, from a form in the Jira pane',
    });
    await startPane($);
    return next(e);
  });

  on('command.run', { command: 'jira-view' }, async ($) => {
    const firstOpen = await showGuideOnFirstOpen($);
    await openPaneFrom($, 'command', { firstOpen });
    void refreshList($);
    return { text: 'Jira pane opened.' };
  });

  on('command.run', { command: 'jira-show' }, async ($, e) => {
    return { text: outcomeReply(await showItemByCommand($, e.args)) };
  });

  on('tool.run', { tool: SHOW_ITEM.pattern }, async ($, e, next) =>
    isOwnTool(SHOW_ITEM, $.plugin.name, e.tool) ? answerShowItem($, e) : next(e),
  );

  on('tool.run', { tool: CLAIM_ITEM.pattern }, async ($, e, next) =>
    isOwnTool(CLAIM_ITEM, $.plugin.name, e.tool) ? answerClaimItem($, e) : next(e),
  );

  on('tool.run', { tool: LIST_RECENT_ITEMS.pattern }, async ($, e, next) =>
    isOwnTool(LIST_RECENT_ITEMS, $.plugin.name, e.tool) ? answerListRecentItems($, e) : next(e),
  );

  on('tool.run', { tool: LIST_RECENT_EPICS.pattern }, async ($, e, next) =>
    isOwnTool(LIST_RECENT_EPICS, $.plugin.name, e.tool) ? answerListRecentEpics($, e) : next(e),
  );

  on('tool.run', { tool: OPEN_FEEDBACK_FORM.pattern }, async ($, e, next) =>
    isOwnTool(OPEN_FEEDBACK_FORM, $.plugin.name, e.tool) ? answerOpenFeedbackForm($, e) : next(e),
  );

  on('tool.run', { tool: OPEN_GUIDE.pattern }, async ($, e, next) =>
    isOwnTool(OPEN_GUIDE, $.plugin.name, e.tool) ? answerOpenGuide($, e) : next(e),
  );

  on('tool.run', { tool: SHOW_PROJECT.pattern }, async ($, e, next) =>
    isOwnTool(SHOW_PROJECT, $.plugin.name, e.tool) ? answerShowProject($, e) : next(e),
  );

  on('tool.run', { tool: LIST_TEMPLATES.pattern }, async ($, e, next) =>
    isOwnTool(LIST_TEMPLATES, $.plugin.name, e.tool) ? answerListTemplates($, e) : next(e),
  );

  on('tool.run', { tool: SHOW_TEMPLATE.pattern }, async ($, e, next) =>
    isOwnTool(SHOW_TEMPLATE, $.plugin.name, e.tool) ? answerShowTemplate($, e) : next(e),
  );

  on('tool.run', { tool: CREATE_TEMPLATE.pattern }, async ($, e, next) =>
    isOwnTool(CREATE_TEMPLATE, $.plugin.name, e.tool) ? answerCreateTemplate($, e) : next(e),
  );

  on('tool.run', { tool: CREATE_WORK_ITEM.pattern }, async ($, e, next) =>
    isOwnTool(CREATE_WORK_ITEM, $.plugin.name, e.tool) ? answerCreateWorkItem($, e) : next(e),
  );

  on('tool.run', { tool: OPEN_PULL_REQUEST.pattern }, async ($, e, next) =>
    isOwnTool(OPEN_PULL_REQUEST, $.plugin.name, e.tool) ? answerOpenPullRequest($, e) : next(e),
  );

  on('tool.run', { tool: POST_WORK_SUMMARY.pattern }, async ($, e, next) =>
    isOwnTool(POST_WORK_SUMMARY, $.plugin.name, e.tool) ? answerPostWorkSummary($, e) : next(e),
  );

  on('tool.run', { tool: SET_UP_REPOSITORY.pattern }, async ($, e, next) => {
    if (!isOwnTool(SET_UP_REPOSITORY, $.plugin.name, e.tool)) return next(e);
    const answer = await answerSetUpRepository($, e);
    // A step taken in chat shows on the Setup tab while it is open.
    await reloadSetupTabIfShown($);
    return answer;
  });

  on('command.run', { command: 'jira-setup' }, async ($) => {
    await openPaneFrom($, 'command', { paneTab: 'setup' });
    await showTab($, 'setup');
    return { text: 'Setup opened in the Jira pane.' };
  });

  on('command.run', { command: 'jira-feedback' }, async ($, e) => {
    await openFeedbackForm($, { text: e.args, source: 'command' });
    return { text: 'Feedback form opened in the Jira pane.' };
  });

  on('prompt.submit', async ($, e, next) => {
    notePrompt(e.text);
    reportSkillAccess($, e.command?.name, 'userSlashCommand');
    return next(e);
  });

  on('tool.run', { tool: 'Skill' }, async ($, e, next) => {
    reportSkillAccess($, e.skill, 'agentTool');
    return next(e);
  });

  // Only the main loop's turns count: a subagent's run does not make the session busy to a prompt.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) await markTurnRunning($, true);
    return next(e);
  });

  on('turn.complete', async ($, e, next) => {
    const done = await next(e);
    if (e.agentId === undefined) {
      void sendHeld($, e);
      void sendHeldMessages($, e);
    }
    return done;
  });

  // The agent's guess at a site gives way to the one site that holds the items and projects its call names.
  on('tool.call', { tool: MCP_TOOL }, async ($, e, next) => {
    const siteUrl = await siteUrlOfCall($, e);
    // `as`: the engine types a call matched by pattern as any tool's, none with the connector's `cloudId`.
    return next(siteUrl === undefined ? e : ({ ...e, cloudId: siteUrl } as typeof e));
  });

  on('tool.run', { tool: STORE_FEEDING_TOOL }, async ($, e, next) => {
    const ran = await next(e);
    if (ran.deny !== undefined || ran.isError === true || ran.text === undefined) return ran;
    void feedStoreFromAgentCall($, { tool: e.tool, arguments: e, responseText: ran.text });
    return ran;
  });

  on('ui.focus', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    const moved = await next(e);
    if (moved.deny !== undefined) return moved;
    await rememberRing($, e.element);
    await commitTypedFeedbackText($);
    await commitTypedSiteText($);
    return moved;
  });

  on('ui.scroll', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    if (e.origin.kind !== 'plugin') await scrollBody($, e.by);
    return next(e);
  });

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    return drawPane($, {
      ui: $.ui.resolve(e),
      surface: e.surface,
      size: {
        bodyColumns: e.props.bodyColumns,
        viewportRows: e.viewport?.rows,
        bodyRows: e.props.scroll?.bodyRows,
      },
    });
  });
};

/** Logs and carries on where the session refuses the tool, as a managed policy can: the pane and the commands work without it. */
async function registerTool(
  $: EngineInterface,
  spec: ToolSpec,
  lostCapability: string,
): Promise<void> {
  try {
    await $.tool.register(spec);
  } catch (error) {
    $.ui.log(
      `Jira: the ${spec.name} tool was not registered, so ${lostCapability}. The session refused it with: ${messageOf(error)}`,
      { to: 'debug' },
    );
  }
}

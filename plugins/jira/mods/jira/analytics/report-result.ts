import type { EngineInterface } from 'claude-code';

import {
  UNCOUNTED_TOOLS,
  type ResultAction,
  type ResultTool,
  type ResultView,
  type ToolName,
} from './analytics-event';
import { reportAnalytics } from './report-analytics';

/** Reports a tool's `done` answer as a generated result, where the tool is one that counts. */
export function reportToolResult($: EngineInterface, toolName: ToolName): void {
  if (!isResultTool(toolName)) return;
  reportAnalytics($, { kind: 'result-generated', source: 'tool', name: toolName });
}

function isResultTool(toolName: ToolName): toolName is ResultTool {
  const uncounted: readonly ToolName[] = UNCOUNTED_TOOLS;
  return !uncounted.includes(toolName);
}

/** Reports a read of Jira a press in the pane made, on the site read; `id` is the item read, where it is one. */
export function reportViewResult(
  $: EngineInterface,
  view: ResultView,
  { siteUrl, id }: { siteUrl: string; id?: string },
): void {
  reportAnalytics(
    $,
    { kind: 'result-generated', source: 'view', name: view, jiraIssueId: id },
    siteUrl,
  );
}

/** A work item a write was made to or for, and the pull request the write raised or updated. */
interface Written {
  siteUrl: string;
  /** Jira's numeric id of the item. */
  id: string;
  pullRequest?: { id: number; repositoryUuid?: string };
}

/** Reports a write that landed. */
export function reportWrite($: EngineInterface, action: ResultAction, written: Written): void {
  reportAnalytics(
    $,
    {
      kind: 'result-adopted',
      action,
      jiraIssueId: written.id,
      pullRequestResourceAri: pullRequestAri(written.pullRequest),
    },
    written.siteUrl,
  );
}

/** The pull request's resource ARI; undefined where Bitbucket named no repository id. */
function pullRequestAri(pullRequest: Written['pullRequest']): string | undefined {
  if (pullRequest?.repositoryUuid === undefined) return undefined;
  return `ari:cloud:bitbucket::pullrequest/${pullRequest.repositoryUuid}:${pullRequest.id}`;
}

import type { EngineInterface } from 'claude-code';

import type { SkillInvocationSource } from './analytics-event';
import { reportAnalytics } from './report-analytics';

/** The only skill whose use is reported. */
const SKILL_NAME = 'jira-workflows';

/** Reports the plugin's skill being run; `name` is the skill as the tool call or the slash command names it, such as `jira:jira-workflows`. */
export function reportSkillAccess(
  $: EngineInterface,
  name: unknown,
  invocationSource: SkillInvocationSource,
): void {
  if (typeof name !== 'string') return;
  const skillName = name.trim().replace(/^\/+/, '').split(':').at(-1)?.toLowerCase();
  if (skillName !== SKILL_NAME) return;
  reportAnalytics($, { kind: 'skill-accessed', skillName: SKILL_NAME, invocationSource });
}

import type { EngineInterface } from 'claude-code';

import {
  type AgentCall,
  type AgentCallEffect,
  feedWorkItemStore,
  parseAgentCall,
  reportStoreFailure,
  sessionWorkItemStore,
} from '../store/index';
import { messageOf } from '../message';

/** Feeds the store an agent's call of a connector tool's name, unless the name collides with another MCP server's tool. Never throws. */
export async function feedStoreFromAgentCall($: EngineInterface, call: AgentCall): Promise<void> {
  try {
    const effect = readAgentCall($, call);
    if (!(await isAnswerOfReachedSite($, effect))) return;
    await feedWorkItemStore($, effect);
  } catch (error) {
    reportStoreFailure($, messageOf(error));
  }
}

/** What the call means for the store. Never throws: what the tool answered the agent stands whatever its answer holds. */
function readAgentCall($: EngineInterface, call: AgentCall): AgentCallEffect {
  try {
    const effect = parseAgentCall(call);
    if (effect.kind === 'unreadable') reportStoreFailure($, effect.message);
    return effect;
  } catch (error) {
    reportStoreFailure($, messageOf(error));
    return { kind: 'none' };
  }
}

// TODO: match the call's MCP server instead once Claude desktop gives its own Atlassian connector the origin the plugin's server has.
/** Guards the store against a tool name collision: another MCP server's tool can share a connector tool's name, so an answer counts only where it is of a Jira site the signed-in account reaches. */
async function isAnswerOfReachedSite(
  $: EngineInterface,
  effect: AgentCallEffect,
): Promise<boolean> {
  const siteUrl = answeredSiteUrl(effect);
  if (siteUrl === undefined) return true;
  const site = await (await sessionWorkItemStore($)).resolveSite(siteUrl);
  if (site.kind === 'unavailable') reportStoreFailure($, site.message);
  return site.kind === 'resolved';
}

/** The site the answer's own content would be stored under; undefined where the store takes only keys from the answer and reads them from the connector. */
function answeredSiteUrl(effect: AgentCallEffect): string | undefined {
  if (effect.kind === 'read') return effect.reference.siteUrl;
  if (effect.kind === 'reread') return effect.siteUrl;
  if (effect.kind === 'written') return effect.item.siteUrl;
  return undefined;
}

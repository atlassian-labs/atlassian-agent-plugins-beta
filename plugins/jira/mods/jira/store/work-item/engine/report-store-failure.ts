import type { EngineInterface } from 'claude-code';

export function reportStoreFailure($: EngineInterface, message: string): void {
  $.ui.log(`Jira work item store: ${message}`, { to: 'debug' });
}

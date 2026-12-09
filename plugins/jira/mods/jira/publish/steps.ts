/** One write of several, as a tool's outcome or the pane's message to the agent reports it. */
export interface Step {
  name: string;
  status: 'done' | 'skipped' | 'failed';
  detail?: string;
}

/** One step alone says nothing its header line does not. */
export function renderSteps(steps: readonly Step[]): string[] {
  if (steps.length < 2) return [];
  const lines = steps.map(({ name, status, detail }) =>
    detail === undefined ? `- ${name}: ${status}` : `- ${name}: ${status}, ${detail}`,
  );
  return ['Steps:', ...lines];
}

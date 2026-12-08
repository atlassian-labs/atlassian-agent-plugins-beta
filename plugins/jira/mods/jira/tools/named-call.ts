/** The call that sends a tool these inputs, every one named. */
export function callWith(tool: string, inputs: Readonly<Record<string, unknown>>): string {
  return `call ${tool} with these inputs: ${JSON.stringify(inputs)}`;
}

/** As `callWith`, leaving out the `choice` the call carried. */
export function callWithoutChoice(tool: string, input: Readonly<Record<string, unknown>>): string {
  return callWith(
    tool,
    Object.fromEntries(Object.entries(input).filter(([name]) => name !== 'choice')),
  );
}

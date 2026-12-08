/** The gates the flag service answered for one account. */
export interface GateValues {
  /** How the service spelled each gate's name in `gates`. */
  nameHash: 'none' | 'djb2';
  /** By the gate's name as `nameHash` spells it. */
  gates: Record<string, boolean>;
}

type GateResolution = { kind: 'assigned'; isEnabled: boolean } | { kind: 'absent' };

export function resolveGate(values: GateValues, name: string): GateResolution {
  const spelling = values.nameHash === 'djb2' ? djb2(name) : name;
  if (!Object.hasOwn(values.gates, spelling)) return { kind: 'absent' };
  return { kind: 'assigned', isEnabled: values.gates[spelling] === true };
}

/** Statsig's name hash: a 32-bit rolling hash, printed unsigned. */
function djb2(text: string): string {
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) - hash + text.charCodeAt(index)) | 0;
  }
  return String(hash >>> 0);
}

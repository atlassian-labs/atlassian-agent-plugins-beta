/** Holds no key or account, so a caller may log it whole. */
export type GateEvaluation =
  | { isEnabled: boolean; source: 'snapshot' | 'network'; reason: 'assigned' }
  | { isEnabled: false; source: 'default'; reason: 'absent' | 'no-account' | 'unavailable' };

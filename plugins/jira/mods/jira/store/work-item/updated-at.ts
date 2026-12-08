// Both are Jira's `updated`, compared as instants whatever their offsets.
export function isEarlier(updatedAt: string, than: string): boolean {
  return Date.parse(updatedAt) < Date.parse(than);
}

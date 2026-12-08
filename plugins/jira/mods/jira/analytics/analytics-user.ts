/** Who an event is sent as: an account id only for an internal user, its hash for anyone else, nobody where the account could not be read. */
export type AnalyticsUser =
  | { kind: 'internal'; accountId: string }
  | { kind: 'external'; hashedAccountId: string }
  | { kind: 'unknown' };

/** Fixed: the warehouse joins on hashes made with it. */
const HASH_SALT = 'atlassian-agent-plugins/analytics/v1';

const INTERNAL_EMAIL_DOMAIN = 'atlassian.com';

/** `emailAddress` decides the segment and is neither kept nor sent; absent, the user is external. */
export async function analyticsUser(
  accountId: string,
  emailAddress: string | undefined,
): Promise<AnalyticsUser> {
  if (isInternal(emailAddress)) return { kind: 'internal', accountId };
  return { kind: 'external', hashedAccountId: await hashIdentifier(accountId) };
}

function isInternal(emailAddress: string | undefined): boolean {
  if (emailAddress === undefined) return false;
  const at = emailAddress.lastIndexOf('@');
  return at > 0 && emailAddress.slice(at + 1).toLowerCase() === INTERNAL_EMAIL_DOMAIN;
}

/** A salted SHA-256 hex digest: the only way the plugin hashes an identifier. */
async function hashIdentifier(value: string): Promise<string> {
  const salted = new TextEncoder().encode(`${HASH_SALT}\u0000${value}`);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', salted));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

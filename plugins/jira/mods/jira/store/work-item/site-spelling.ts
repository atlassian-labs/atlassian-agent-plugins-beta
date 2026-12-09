const ATLASSIAN_SITE_DOMAIN = 'atlassian.net';

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export interface SiteSpelling {
  /** What the spelling is looked up and recorded as: a UUID as it is, anything else as its host. */
  alias: string;
  /** What the connector is given as the site. It refuses a bare tenant name. */
  cloudId: string;
}

/** Undefined where the text is not an https URL, a hostname, a tenant name or the connector's UUID. */
export function parseSiteSpelling(text: string): SiteSpelling | undefined {
  const spelling = text.trim().toLowerCase();
  if (UUID.test(spelling)) return { alias: spelling, cloudId: spelling };
  const withScheme = spelling.includes('://') ? spelling : `https://${spelling}`;
  if (!URL.canParse(withScheme)) return undefined;
  const { protocol, host, hostname } = new URL(withScheme);
  if (protocol !== 'https:') return undefined;
  const alias = hostname.includes('.') ? host : `${hostname}.${ATLASSIAN_SITE_DOMAIN}`;
  return { alias, cloudId: `https://${alias}` };
}

const GATE_URL = 'https://api.atlassian.com/flags/api/v2/frontend/experimentValues';

/** The Switcheroo target app a gate must be attached to for this store to see it. */
const TARGET_APP = 'atlassian-agent-plugins_cli';

/** A public client key. */
const CLIENT_KEY = '34027f29-7934-4233-8ba1-6d7b21d759e9';

interface GateRequest {
  url: string;
  init: { method: 'POST'; headers: Record<string, string>; body: string };
}

export function gateRequest(accountId: string): GateRequest {
  return {
    url: GATE_URL,
    init: {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-KEY': CLIENT_KEY,
        'X-Client-Name': 'atlassian-agent-plugins',
      },
      body: JSON.stringify({
        targetApp: TARGET_APP,
        identifiers: { atlassianAccountId: accountId },
        customAttributes: {},
      }),
    },
  };
}

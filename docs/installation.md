# Installation

## Requirements

- [Claude Code](https://code.claude.com/docs). The `jira` plugin ships a Claude Code manifest
  only; Codex can install the `memory` plugin instead. Other agent harnesses cannot load it as-is.
- For the `memory` plugin only: the Atlassian Teamwork Graph CLI, `twg` — the plugin drives it
  and does not bundle it. Install it from
  <https://developer.atlassian.com/cloud/twg-cli/getting-started/installation/> and sign in with
  `twg login`. Sign-in is interactive and needs a real terminal. The `jira` plugin does not use
  `twg`: from 0.24.0 it reaches Jira through the Atlassian MCP server, which you
  [sign in to](#sign-in) after installing.
- Node.js 20.6 or later — used by the plugin's hooks and scripts.
- Git — Claude Code clones the marketplace repository over your existing git credentials.
- An Atlassian account with access to the Jira site you want to work against.

## How this works

This repository is both the source and the distribution channel. There is no registry and
no build artefact:

1. You add the repository as a **marketplace**. Claude Code reads
   `.claude-plugin/marketplace.json`; Codex reads `.agents/plugins/marketplace.json`.
2. You **install** a plugin listed there. Claude Code loads it from `plugins/<name>/`; Codex
   copies that directory into its own plugin cache.
3. Updates arrive when the host re-reads the repository's default branch. Codex also needs the
   plugin added again after a marketplace refresh, because its install is a copy.

That means merging to `main` publishes. There is no staging step between a change and your
next update.

## Install

Claude Code:

```bash
claude plugin marketplace add https://github.com/atlassian-labs/atlassian-agent-plugins-beta.git
claude plugin install jira@atlassian-beta-marketplace
```

Start a new session afterwards — plugins load at session start.

## Sign in

The `jira` plugin ships the Atlassian MCP server (`https://mcp.atlassian.com/v2/mcp`) and
reaches Jira through it. In a new session, run `/mcp`, choose the Atlassian server and sign in
with your Atlassian account in the browser. Sign-in is interactive, so the agent cannot do it for
you. A `twg login` does not sign you in to this server.

## Verify

```bash
claude plugin list                 # is it installed and enabled?
claude plugin marketplace list     # is the marketplace registered?
```

## Update

```bash
claude plugin marketplace update atlassian-beta-marketplace
claude plugin update jira
```

Then restart your session. Check the version in `claude plugin list` against
`plugins/jira/.claude-plugin/plugin.json` to confirm the update took.

Updating the `jira` plugin from a version before 0.24.0 moves you from the `twg` command-line
tool to the Atlassian MCP server, so [sign in](#sign-in) once after the update. See
**Already installed?** in the [Jira plugin README](plugins/jira/README.md#already-installed).

> [!IMPORTANT]
> There is no pinning. Beta plugins are expected to change under you, sometimes in
> breaking ways. If you need a fixed version, install from a local checkout of a specific
> commit (below) — but then you own keeping it current.

## Disable without uninstalling

Useful when you want to rule the plugin out while debugging something else:

```bash
claude plugin disable jira
claude plugin enable jira
```

## Uninstall

```bash
claude plugin uninstall jira
claude plugin marketplace remove atlassian-beta-marketplace
```

If you installed the Jira plugin in Codex before it became Claude Code only, it no longer
updates there. Remove it with `codex plugin remove jira@atlassian-beta-marketplace`.

Uninstalling removes the plugin from Claude Code. It changes nothing in Jira: anything the
plugin already wrote to your Atlassian sites stays there.

## Install from a local checkout

For development, for reviewing a change before it ships, or for pinning to a known commit:

```bash
git clone https://github.com/atlassian-labs/atlassian-agent-plugins-beta.git
cd atlassian-agent-plugins-beta
git checkout <commit-or-branch>          # optional: pin to a known-good point

claude plugin marketplace add ./
claude plugin install jira@atlassian-beta-marketplace
```

A local marketplace and the remote one share the marketplace name, so remove one before
adding the other to avoid ambiguity:

```bash
claude plugin marketplace remove atlassian-beta-marketplace
```

## Troubleshooting

See [troubleshooting.md](troubleshooting.md).

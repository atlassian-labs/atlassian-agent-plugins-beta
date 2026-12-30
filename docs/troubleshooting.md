# Troubleshooting

Work down the list — the causes are ordered by how often they turn out to be the problem.

## The plugin does not appear after installing

```bash
claude plugin list
```

1. **You did not restart.** Plugins load at session start. Exit Claude Code and start a new
   session.
2. **It is installed but disabled.** `claude plugin enable jira`.
3. **The install did not actually succeed.** Re-run the install and read the output rather
   than assuming:

   ```bash
   claude plugin install jira@atlassian-beta-marketplace
   ```

## `claude plugin marketplace add` fails

- **Repository not found / permission denied** — while the repository is private, you need
  access and working git credentials. Confirm with
  `git clone https://github.com/atlassian-labs/atlassian-agent-plugins-beta.git` in a
  scratch directory. If that fails, the problem is git access, not Claude Code.
- **Already added** — a marketplace name can only be registered once. Remove and re-add:

  ```bash
  claude plugin marketplace remove atlassian-beta-marketplace
  claude plugin marketplace add https://github.com/atlassian-labs/atlassian-agent-plugins-beta.git
  ```

- **You added a local checkout earlier** — a local and remote copy share the marketplace
  name. `claude plugin marketplace list` shows which one is registered.

## The plugin is installed but does nothing

1. **The agent did not pick the plugin for your request.** Start the request with
   `/jira:jira-workflows`, for example `/jira:jira-workflows show me PROJ-123`. If that works
   but the plain request did not, please [let us know](support.md).
2. **You are not signed in.** Run `/mcp` and check the Atlassian server is connected. See
   [Authentication errors](#authentication-errors).
3. **You have an old version.** Run `claude plugin list`, note the version, and compare it
   against `plugins/jira/.claude-plugin/plugin.json` on `main`. To update, see
   [installation.md](installation.md#update).

## `twg: command not found`

Only the `memory` plugin drives the `twg` command-line tool, which it does not bundle.
`command not found` means `twg` is not installed or is not on your `PATH`. Install it from
<https://developer.atlassian.com/cloud/twg-cli/getting-started/installation/>.

The `jira` plugin does not use `twg`. If it asks for `twg`, you have a version before 0.24.0:
update it as described in **Already installed?** in the
[Jira plugin README](plugins/jira/README.md#already-installed).

## Authentication errors

Sign-in is interactive, so the agent will tell you what to run rather than doing it for you.
That is deliberate, not a bug.

- **`jira` plugin** — the agent reports that the Atlassian connector is waiting for you to
  sign in, or is not connected. Run `/mcp`, choose the Atlassian server and sign in. If the
  server is listed as turned off or not approved, turn it on or approve it there. If your
  organization's MCP policy refuses it, ask your administrator to allow
  `https://mcp.atlassian.com/v2/mcp`.
- **`memory` plugin** — an auth error such as `AUTH_REQUIRED` means you are not signed in to
  `twg`, or your session has expired. Run `twg login` in your own terminal.

If you are signed in but get permission errors on a specific item, check you can open that
item in a browser as the same account. The plugin acts as you — it cannot see anything you
cannot.

## The agent did the wrong thing

This is the most valuable thing you can report, and it does not look like a crash.

1. If anything was written to Jira, check and correct it — this is beta software and it is
   not authoritative.
2. [Open an issue](https://github.com/atlassian-labs/atlassian-agent-plugins-beta/issues)
   with the prompt, the plugin version, what it did, and what it should have done. See
   [support.md](support.md#how-to-file-a-useful-issue).

## Rule the plugin out entirely

```bash
claude plugin disable jira
```

Restart, and reproduce. If the problem persists with the plugin disabled, it is not this
plugin.

## Still stuck

[Open an issue](https://github.com/atlassian-labs/atlassian-agent-plugins-beta/issues) —
including for questions. A question here usually means these docs are unclear, which is
itself worth fixing.

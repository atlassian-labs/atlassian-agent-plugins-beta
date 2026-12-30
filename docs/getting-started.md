# Getting started

This guide takes you from nothing to a working install of the `jira` plugin.

> [!WARNING]
> This is a beta release channel. See [beta-program.md](beta-program.md) for what that
> means before you use it on work that matters.

## 1. Check the prerequisites

| Requirement                                     | Check with           | Notes                                            |
| ----------------------------------------------- | -------------------- | ------------------------------------------------ |
| [Claude Code](https://code.claude.com/docs)     | `claude --version`   | The `jira` plugin is for Claude Code only.       |
| Node.js 20.6 or later                           | `node --version`     | Needed by the plugin's hooks and scripts.        |
| An Atlassian account with access to a Jira site | Sign in to your site | The plugin acts as you; it grants no new access. |

If `claude` is not found, install it first — nothing below will work without it.

## 2. Add the marketplace

A _marketplace_ is a git repository your agent reads plugin listings from. Adding one does
not install anything; it tells the host where to look.

```bash
claude plugin marketplace add https://github.com/atlassian-labs/atlassian-agent-plugins-beta.git
```

## 3. Install the plugin

```bash
claude plugin install jira@atlassian-beta-marketplace
```

The `@atlassian-beta-marketplace` suffix names the marketplace to install from. It is
required when more than one marketplace offers a plugin with the same name.

## 4. Restart and verify

Plugins load at session start, so **start a new session**. Then:

```bash
claude plugin list
```

`jira` should appear as installed and enabled, with its version. If it does not,
see [troubleshooting.md](troubleshooting.md).

## 5. Complete plugin setup

The plugin reaches Jira through the Atlassian MCP server, which it ships with. Sign in to it
once:

1. In the new session, run `/mcp`.
2. Choose the Atlassian server and sign in with your Atlassian account in the browser. Sign-in
   is interactive, so the agent cannot do it for you.
3. Ask _"Show me PROJ-123"_ with one of your own work item keys to confirm it works.

The plugin does not use the `twg` command-line tool. If you installed a version before 0.24.0,
which did, see **Already installed?** in the
[Jira plugin README](plugins/jira/README.md#already-installed).

## 6. Run your first task

Use plain language. A work item key such as PROJ-123, or a pasted Jira link, both work. Start
by reading one of your own work items:

```
> Show me PROJ-123
```

Then take one from start to finish:

1. Say _"Let's work on PROJ-123."_ The agent assigns the work item to you, moves it to In
   Progress and creates a branch named after it.
2. Make the change with the agent.
3. Say _"Publish the changes for PROJ-123."_ The agent shows you the summary comment and the
   pull request description. Once you approve them, it pushes the branch, opens the pull
   request, posts the summary on the work item and moves it to review.

Ask _"How do I use jira-workflows?"_ at any time to see the built-in guide. More requests and
worked examples are in the [Jira plugin README](plugins/jira/README.md#what-you-can-do).

## Where to go next

- [Installation](installation.md) — updating, uninstalling, local checkouts.
- [Beta program](beta-program.md) — versioning, breaking changes, feedback.
- [Data and privacy](data-and-privacy.md) — what the plugin reads and writes.
- [Troubleshooting](troubleshooting.md) — when something does not work.

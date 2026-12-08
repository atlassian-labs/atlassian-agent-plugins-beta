---
name: jira-workflows
description: >
  Use when a Jira ticket, issue, bug, story, epic, board, or sprint is the
  subject, by PROJ-123 or URL. Get, search, JQL, create, update, assign,
  transition, close, comment. Also when
  asked to work on, pick up, start, or claim an item, and when asked to
  publish the changes for an item: open its pull request and post the
  writeback. Also when asked what this Jira plugin does or how to use it, and
  when asked to send feedback about it to Atlassian.
allowed-tools:
  - Read
  - Bash(git status:*)
  - Bash(git diff:*)
  - Bash(git add:*)
  - Bash(git commit:*)
  - Bash(git push -u origin HEAD)
---

# jira-workflows

## How To Route

1. Match the request to the most specific Intent below, then load only that
   row's files. If two rows match, load both. Preload nothing else.
2. Read each loaded file in full before acting.
3. When no row matches, call the registered tool whose description fits the request; where none
   does, use the Atlassian connector's tools.

## Routes

| Intent | Load and follow |
| --- | --- |
| Learn what this skill does or how to ask for it: "how do I use this", "what can you do" | Call the `open_guide` tool |
| Work on, pick up, start, take, claim, or execute a work item | Call the `claim_item` tool |
| Create a work item | `references/create-work-item.md` |
| See, open, or show a work item | Call the `show_item` tool |
| Read a work item's content: its fields, description, comments, links, history, or attachments | Use the Atlassian connector's tools. Read several keys with one search. After two failed attempts at the same data, stop and report what was tried and what came back |
| Show an epic's children, progress, or status | Read the epic and its children in one search with the Atlassian connector's tools. |
| List recent work or recent work items | Call the `list_recent_items` tool |
| List recent, prior, or "my" epics | Call the `list_recent_epics` tool |
| Publish the changes for a work item, or open its pull request | Call the `open_pull_request` tool |
| Post a work item's writeback or work summary | Call the `post_work_summary` tool |
| Send feedback, a bug report, or a suggestion about this plugin to Atlassian | Call the `open_feedback_form` tool |

## Product Boundaries

- "Issue" and "work item" name the same object.
- A Jira space is a Jira project, not an Atlas project or a Confluence space.
- JSM approvals, portals, queues, request types, and SLAs are not work item
  operations, even though a request has an underlying work item.

## Handoffs

For work beyond Jira, apply this skill only to the Jira-linked steps.

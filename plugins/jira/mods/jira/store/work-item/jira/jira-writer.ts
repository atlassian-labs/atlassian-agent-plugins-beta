import type { FieldValues } from '../model/field-values.js';
import type { Transition } from '../model/transition.js';
import type { WorkItemReference } from '../model/work-item-reference.js';
import type { WrittenWorkItemParse } from './parse-written-work-item.js';
import type { AccountRead } from './read-account-id.js';

/** The connector calls a write to a work item needs. */
export interface JiraWriter {
  /** The account every write is made as, read from the connector on each call. */
  signedInAccountId(): Promise<AccountRead>;
  /** The moves the workflow offers the signed-in account from the item's status. */
  listTransitions(reference: WorkItemReference): Promise<TransitionsRead>;
  assign(reference: WorkItemReference, accountId: string): Promise<Write>;
  transition(reference: WorkItemReference, transitionId: string): Promise<Write>;
  /** Adds a comment, its body markdown. */
  comment(reference: WorkItemReference, body: string): Promise<CommentWrite>;
  create(draft: WorkItemDraft): Promise<Write>;
  /** Links the blocker to the blocked item with the site's blocking link type. */
  linkBlocking(siteUrl: string, link: BlockingLink): Promise<LinkWrite>;
}

export interface BlockingLink {
  linkTypeName: string;
  blockerKey: string;
  blockedKey: string;
}

/** A new work item as the user approved it. */
export interface WorkItemDraft {
  siteUrl: string;
  projectKey: string;
  workType: string;
  summary: string;
  /** Markdown. */
  description: string;
  parentKey?: string;
  /** Resolved by the connector by each field's name. */
  fields: FieldValues;
}

/** The write did not land, or its answer could not be read. */
interface Failed {
  kind: 'failed';
  message: string;
}

export type TransitionsRead = { kind: 'transitions'; transitions: readonly Transition[] } | Failed;

/** `commentId` is absent where Jira's answer names none. */
export type CommentWrite =
  { kind: 'commented'; commentId?: string } | { kind: 'refused'; message: string } | Failed;

export type LinkWrite = { kind: 'linked' } | { kind: 'refused'; message: string } | Failed;

export type Write =
  /** The item as the write left it. */
  | Extract<WrittenWorkItemParse, { kind: 'written' }>
  /** Jira was reached and would not make the change. */
  | { kind: 'refused'; message: string }
  | Failed;

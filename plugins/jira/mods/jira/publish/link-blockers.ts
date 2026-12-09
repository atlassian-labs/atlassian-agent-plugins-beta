import type { EngineInterface } from 'claude-code';

import { reportWrite } from '../analytics/index';
import { messageOf } from '../message';
import {
  feedWorkItemStore,
  type JiraWriter,
  type LinkWrite,
  reportStoreFailure,
  sessionJiraWriter,
  sessionWorkItemStore,
} from '../store/index';
import type { HeldBlocking, HeldBlockingLink } from '../types';

export type LinkMade = { link: HeldBlockingLink; write: LinkWrite };

/** Links each item to `key` with the site's blocking type, in order. Where Jira first refuses a link, re-reads the site's link types once and retries it where the stored type is gone. */
export async function linkBlockers(
  $: EngineInterface,
  { siteUrl, key, id }: { siteUrl: string; key: string; id: string },
  { linkTypeName, links }: HeldBlocking,
): Promise<readonly LinkMade[]> {
  const writer = sessionJiraWriter($);
  const made: LinkMade[] = [];
  let typeName = linkTypeName;
  let hasReread = false;
  for (const link of links) {
    const write = await linkOne(writer, { siteUrl, key, typeName }, link);
    if (write.kind !== 'refused' || hasReread) {
      made.push({ link, write });
      continue;
    }
    hasReread = true;
    const fresh = await freshTypeName($, siteUrl, typeName);
    typeName = fresh ?? typeName;
    const retried =
      fresh === undefined ? write : await linkOne(writer, { siteUrl, key, typeName }, link);
    made.push({ link, write: retried });
  }
  const linked = made.filter(({ write }) => write.kind === 'linked').map(({ link }) => link.key);
  linked.forEach(() => reportWrite($, 'workItemLinked', { siteUrl, id }));
  if (linked.length > 0) {
    // Not `key`: its links come with the full read that shows it, and a search that has not indexed a new item yet would remove its record.
    await feedWorkItemStore($, { kind: 'reread', siteUrl, keys: linked });
  }
  return made;
}

async function linkOne(
  writer: JiraWriter,
  { siteUrl, key, typeName }: { siteUrl: string; key: string; typeName: string },
  link: HeldBlockingLink,
): Promise<LinkWrite> {
  const isBlocker = link.relation === 'blocked-by';
  try {
    return await writer.linkBlocking(siteUrl, {
      linkTypeName: typeName,
      blockerKey: isBlocker ? link.key : key,
      blockedKey: isBlocker ? key : link.key,
    });
  } catch (error) {
    return { kind: 'failed', message: messageOf(error) };
  }
}

/** The site's blocking type as Jira now answers it, where it is not the one stored; undefined where it is, or where the read fails and the refusal stands. */
async function freshTypeName(
  $: EngineInterface,
  siteUrl: string,
  storedName: string,
): Promise<string | undefined> {
  try {
    const fresh = await (await sessionWorkItemStore($)).rereadBlockingLinkType(siteUrl);
    if (fresh.kind !== 'found' || fresh.linkType.name === storedName) return undefined;
    return fresh.linkType.name;
  } catch (error) {
    reportStoreFailure($, messageOf(error));
    return undefined;
  }
}

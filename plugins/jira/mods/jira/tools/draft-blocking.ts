import type { EngineInterface } from 'claude-code';

import {
  type LinkType,
  sessionJiraReader,
  sessionWorkItemStore,
  WORK_ITEM_KEY,
} from '../store/index';
import type { HeldBlocking, HeldBlockingLink } from '../types';
import {
  connectorUnread,
  refused,
  type OptionsDecision,
  type Refused,
  type Unavailable,
} from './outcome';
import { decodeLinkTypeChoice, encodeLinkTypeChoice } from './link-type-choice';
import { notInJira } from './resolve-work-item';

type RequestedLink = Omit<HeldBlockingLink, 'status'>;

type BlockingInput = { blocked_by?: string; blocks?: string; choice?: string };

interface BlockingCall {
  input: BlockingInput;
  /** create_work_item's call without a `choice`, every input named. */
  call: string;
  /** The same call as it was made, for after a failed read. */
  retry: string;
}

export type SettledBlocking =
  { kind: 'settled'; blocking: HeldBlocking | null } | OptionsDecision | Refused | Unavailable;

/** The links `blocked_by` and `blocks` ask for, checked before anything is created: the site's blocking type, and each linked item's status. Writes nothing to Jira. */
export async function settleBlocking(
  $: EngineInterface,
  siteUrl: string,
  { input, call, retry }: BlockingCall,
): Promise<SettledBlocking> {
  const requested = requestedLinks({ input, call, retry });
  if (requested.kind === 'refused') return requested;
  if (requested.links.length === 0) return { kind: 'settled', blocking: null };
  const linkType = await blockingType($, siteUrl, { input, call, retry });
  if (linkType.kind !== 'type') return linkType;
  const links = await withStatuses($, siteUrl, { requested: requested.links, retry });
  if (links.kind !== 'links') return links;
  return { kind: 'settled', blocking: { linkTypeName: linkType.name, links: links.links } };
}

/** The keys `blocked_by` and `blocks` name, each once. */
function requestedLinks({
  input,
  call,
}: BlockingCall): { kind: 'links'; links: readonly RequestedLink[] } | Refused {
  const links: RequestedLink[] = [];
  const asked: [string, string | undefined, RequestedLink['relation']][] = [
    ['blocked_by', input.blocked_by, 'blocked-by'],
    ['blocks', input.blocks, 'blocks'],
  ];
  for (const [name, given, relation] of asked) {
    const keys = (given ?? '').split(',').map((key) => key.trim().toUpperCase());
    const wrong = keys.find((key) => key !== '' && !WORK_ITEM_KEY.test(key));
    if (wrong !== undefined) {
      return refused(
        'invalid',
        `"${wrong}" in ${name} is not a work item key.`,
        'Pass keys separated by commas, such as PROJ-1, PROJ-2.',
      );
    }
    const unique = [...new Set(keys.filter((key) => key !== ''))];
    const both = unique.find((key) => links.some((link) => link.key === key));
    if (both !== undefined) {
      return refused(
        'invalid',
        `${both} is in both blocked_by and blocks, so the new item would both block it and be blocked by it.`,
        `Ask the user which it is, then ${call}, with ${both} in one of them.`,
      );
    }
    links.push(...unique.map((key) => ({ key, relation })));
  }
  return { kind: 'links', links };
}

type ChosenType = { kind: 'type'; name: string } | OptionsDecision | Refused | Unavailable;

/** The site's blocking link type; where several fit and none is settled, the user picks one, kept for later creates on the site. */
async function blockingType(
  $: EngineInterface,
  siteUrl: string,
  { input: { choice }, call, retry }: BlockingCall,
): Promise<ChosenType> {
  const store = await sessionWorkItemStore($);
  const found = await store.blockingLinkType(siteUrl);
  const host = new URL(siteUrl).host;
  if (found.kind === 'unavailable') {
    return connectorUnread({
      what: `${host}'s link types could not be read from Jira`,
      consequence: 'nothing was created',
      reason: found.message,
      retry,
    });
  }
  if (found.kind === 'missing') {
    return refused(
      'invalid',
      `${host} has no link type worded "is blocked by", so the links cannot be made. Nothing was created.`,
      `Tell the user. Where they still want the item, ${call}, without \`blocked_by\` and \`blocks\`.`,
    );
  }
  if (found.kind === 'found') return { kind: 'type', name: found.linkType.name };
  const offered = found.candidates.map((candidate) => candidate.name);
  const picked = choice === undefined ? undefined : decodeLinkTypeChoice(choice);
  if (choice !== undefined && picked === undefined) {
    return refused(
      'invalid',
      'That `choice` is not one create_work_item offered.',
      `To be asked afresh, ${call}, then answer the decision it gives with one of its options.`,
    );
  }
  if (picked === undefined || !isSameOffer(picked, offered)) {
    return linkTypeDecision(host, found.candidates, call);
  }
  await store.chooseBlockingLinkType(siteUrl, picked.chosen);
  return { kind: 'type', name: picked.chosen };
}

function isSameOffer(
  picked: { chosen: string; offered: readonly string[] },
  offered: readonly string[],
): boolean {
  const isOffered = (name: string) => offered.includes(name);
  return (
    isOffered(picked.chosen) &&
    picked.offered.length === offered.length &&
    picked.offered.every(isOffered)
  );
}

function linkTypeDecision(
  host: string,
  candidates: readonly LinkType[],
  call: string,
): OptionsDecision {
  const offered = candidates.map((candidate) => candidate.name);
  return {
    kind: 'decide',
    code: 'link-type',
    askUser: true,
    question: `Which link type marks one work item as blocking another on ${host}?`,
    facts: {},
    shown: null,
    options: candidates.map(({ name, inward, outward }) => ({
      label: name,
      detail: `reads "${outward}" and "${inward}".`,
      choice: encodeLinkTypeChoice(name, offered),
    })),
    next: `Ask the user which, then ${call} and that option's \`choice\`. Tell them their answer is kept for later creates on ${host}.`,
  };
}

/** Each linked item with its status as Jira answers it now. */
async function withStatuses(
  $: EngineInterface,
  siteUrl: string,
  { requested, retry }: { requested: readonly RequestedLink[]; retry: string },
): Promise<{ kind: 'links'; links: readonly HeldBlockingLink[] } | Refused | Unavailable> {
  const reader = sessionJiraReader($);
  const reads = await Promise.all(
    requested.map(async (link) => ({
      link,
      read: await reader.readFull({ siteUrl, key: link.key }),
    })),
  );
  const links: HeldBlockingLink[] = [];
  for (const { link, read } of reads) {
    const { key, relation } = link;
    if (read.kind === 'gone') {
      return notInJira(
        key,
        `Nothing was created. Check the key with the user, then ${retry}, with ${key} corrected.`,
      );
    }
    if (read.kind === 'failed') {
      return connectorUnread({
        what: `${key} could not be read from Jira`,
        consequence: 'nothing was created',
        reason: read.message,
        retry,
      });
    }
    links.push({ key, relation, status: read.item.status.name });
  }
  return { kind: 'links', links };
}

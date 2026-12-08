import type { WorkItemReference } from '../model/work-item-reference.js';
import { splitKey } from '../work-item-key.js';

const WORK_ITEM_FILE_SUFFIX = '.json';

export function workItemPath(root: string, reference: WorkItemReference): string {
  const { projectKey, number } = splitKey(reference.key);
  const directory = workItemsDirectory(root, reference.siteUrl, projectKey);
  return `${directory}/${encodeSegment(`${number}${WORK_ITEM_FILE_SUFFIX}`)}`;
}

export function workItemsDirectory(root: string, siteUrl: string, projectKey: string): string {
  return join(root, [...projectSegments(siteUrl, projectKey), 'work-items']);
}

/** Undefined where the file name is not a work item file's. */
export function workItemKeyOfFile(projectKey: string, fileName: string): string | undefined {
  if (!fileName.endsWith(WORK_ITEM_FILE_SUFFIX)) return undefined;
  return `${projectKey}-${decodeURIComponent(fileName.slice(0, -WORK_ITEM_FILE_SUFFIX.length))}`;
}

export function projectPath(root: string, siteUrl: string, projectKey: string): string {
  return join(root, [...projectSegments(siteUrl, projectKey), 'project.json']);
}

export function projectIndexPath(root: string, siteUrl: string, projectKey: string): string {
  return join(root, [...projectSegments(siteUrl, projectKey), 'index.json']);
}

export function configurationPath(root: string, siteUrl: string, projectKey: string): string {
  return join(root, [...projectSegments(siteUrl, projectKey), 'configuration.json']);
}

export function currentUserPath(root: string): string {
  return join(root, ['current-user.json']);
}

export function siteAliasesPath(root: string, siteUrl: string): string {
  return join(root, [...siteSegments(siteUrl), 'aliases.json']);
}

export function linkTypesPath(root: string, siteUrl: string): string {
  return join(root, [...siteSegments(siteUrl), 'link-types.json']);
}

export function blockingLinkTypePath(root: string, siteUrl: string): string {
  return join(root, [...siteSegments(siteUrl), 'blocking-link-type.json']);
}

export function sitesDirectory(root: string): string {
  return join(root, ['sites']);
}

export function projectsDirectory(root: string, siteUrl: string): string {
  return join(root, siteProjectsSegments(siteUrl));
}

/** The inverse of the site directory a site URL is filed under. */
export function siteUrlOfDirectory(directoryName: string): string {
  return `https://${decodeURIComponent(directoryName)}`;
}

/** The inverse of the project directory a project key is filed under. */
export function projectKeyOfDirectory(directoryName: string): string {
  return decodeURIComponent(directoryName);
}

function projectSegments(siteUrl: string, projectKey: string): string[] {
  return [...siteProjectsSegments(siteUrl), projectKey];
}

function siteProjectsSegments(siteUrl: string): string[] {
  return [...siteSegments(siteUrl), 'projects'];
}

function siteSegments(siteUrl: string): string[] {
  return ['sites', new URL(siteUrl).host];
}

function join(root: string, segments: readonly string[]): string {
  return [root, ...segments.map(encodeSegment)].join('/');
}

// encodeURIComponent leaves `.` alone, so a segment of only dots would still climb.
function encodeSegment(segment: string): string {
  const encoded = encodeURIComponent(segment);
  return /^\.*$/.test(encoded) ? encoded.replaceAll('.', '%2E') : encoded;
}

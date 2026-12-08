import type { WorkItemIndexEntry } from './model/project-index.js';

const EXPIRY_AGE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const EPIC_HIERARCHY_LEVEL = 1;

/** Below an epic and not viewed within the expiry age, so the sweep deletes it. */
export function isExpired(entry: WorkItemIndexEntry, now: Date): boolean {
  return entry.type.hierarchyLevel < EPIC_HIERARCHY_LEVEL && isPastExpiryAge(entry, now);
}

/** An epic or above not viewed within the expiry age, which only the user removes. */
export function isStale(entry: WorkItemIndexEntry, now: Date): boolean {
  return entry.type.hierarchyLevel >= EPIC_HIERARCHY_LEVEL && isPastExpiryAge(entry, now);
}

// An unreadable view time parses to NaN, which is never past the age.
function isPastExpiryAge(entry: WorkItemIndexEntry, now: Date): boolean {
  const viewedAt =
    entry.detail === 'full' ? Date.parse(entry.detailSyncedAt) : entry.fileModifiedAt;
  return now.getTime() - viewedAt > EXPIRY_AGE_DAYS * DAY_MS;
}

/**
 * When Today refreshes the brief on its own and how often the button may. Pure, unit tested in
 * tests/unit/brief-freshness.test.ts; the server keeps its own gaps too (MIN_GAP_SECONDS in ingest.ts).
 */

/** A brief older than this is refreshed when Today opens. */
export const STALE_MS = 5 * 60_000;
/** The button waits this long between refreshes. */
export const MANUAL_GAP_MS = 60_000;
/** When another reader's refresh is running, look again after this long. */
export const BUSY_WAIT_MS = 15_000;

/** Whether a brief last brought up to date at `updatedAt` (ISO; none yet counts as stale) is stale at `now`. */
export function isStale(updatedAt: string | undefined, now: number): boolean {
  if (!updatedAt) return true;
  const at = new Date(updatedAt).getTime();
  return Number.isNaN(at) || now - at > STALE_MS;
}

/** Whether the button may refresh at `now`, its last refresh at `last` (0 for never). */
export function canRefreshManually(last: number, now: number): boolean {
  return last === 0 || now - last >= MANUAL_GAP_MS;
}

/**
 * What one schedule tick runs. Vercel Hobby allows 5,000 schedule runs a billing period (scheduled and manual
 * runs together; over that it skips every scheduled run until the next period), so the site has one schedule,
 * `tick` in vercel.json: `POST /api/tick` every 15 minutes, about 2,976 runs a month. Each tick runs the jobs
 * that are due (src/features/schedule/run.ts). Hobby may start a run anywhere in its 15 minutes, so nothing
 * here counts on the minute a tick lands on for correctness.
 */

export type TickJob = "gmail" | "news" | "media" | "warm" | "live" | "dispatch" | "postgame";

const TICK_MINUTES = 15;

/**
 * The media job is due once its last successful run is this old. Ticks come about every 15 minutes, but any
 * time within each quarter hour: below an hour, so the tick near the hour mark runs it even if it lands early;
 * above 45 minutes, so the tick before it never does. A failed run keeps the old success time, so the next
 * tick tries again.
 */
export const MEDIA_EVERY_MS = 50 * 60_000;

/**
 * Per job, how long a tick waits for it before reporting it as timed out and answering: the jobs run side by
 * side, so the tick takes as long as the slowest budget, well under the 300 seconds a Hobby function may run.
 */
export const BUDGET_MS: Record<TickJob, number> = {
  gmail: 60_000,
  news: 120_000,
  media: 120_000,
  warm: 120_000,
  live: 60_000,
  dispatch: 30_000,
  postgame: 60_000,
};

/**
 * The jobs a tick at `now` runs: the Gmail sync, the brief's news, the live windows (live.ts), the GitHub workflow
 * dispatch (dispatch.ts, which works out for itself which workflows are due) and the post-game finishing every
 * tick, the brief's media when its last success is `MEDIA_EVERY_MS` old (or unknown), and the cache warming on
 * every other quarter hour (the even ones: :00-:14 and :30-:44). Warming is not exact: with Hobby's jitter two
 * ticks can land in the same half hour, so a half hour may be warmed twice or not at all, which only costs a cold
 * read now and then.
 */
export function tickJobs(now: Date, mediaLastSuccess: Date | undefined): TickJob[] {
  const jobs: TickJob[] = ["gmail", "news", "live", "dispatch", "postgame"];
  if (!mediaLastSuccess || now.getTime() - mediaLastSuccess.getTime() >= MEDIA_EVERY_MS) jobs.push("media");
  if (Math.floor(now.getUTCMinutes() / TICK_MINUTES) % 2 === 0) jobs.push("warm");
  return jobs;
}

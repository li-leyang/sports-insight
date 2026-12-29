import { connection } from "next/server";
import { daysAnywhere } from "@/features/calendar/model";
import { getRecords } from "@/features/records/api";
import { seasonSalaries } from "@/features/salaries/api";
import { currentSeasonEnd } from "@/features/salaries/model";
import { leagueStats, profileStats } from "@/features/stats/api";
import { isScheduled } from "@/lib/cron";
import { getAllPlayers, getStandings } from "@/lib/espn/client";

/** Long enough for a cold start of everything (a season of box scores, the records' 90 players); Hobby allows 300. */
export const maxDuration = 120;

/**
 * Keeps the shared cache warm for the pages that are slow to work out from nothing (vercel.json `schedules`,
 * every 30 minutes): the league's numbers behind Rankings and the team rosters, the player profiles, the
 * Records boards, this season's salaries, the standings and the search index. Those are kept for minutes to
 * hours and then expire, so the first reader after a quiet night (or a deploy) waited seconds on ESPN and a
 * season of box scores; now this run does. Entries that are only stale are served at once and refreshed in
 * the background, so a run is quick when everything is warm, and the freshness stamps still say when each
 * source was read. Answers which reads failed, if any, with a 500 so the schedule's history shows it.
 */
async function handle(request: Request) {
  await connection();
  if (!isScheduled(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const started = Date.now();
  const failed: string[] = [];
  let warmed = 0;
  const run = async (reads: [string, () => Promise<unknown>][]) => {
    const results = await Promise.allSettled(reads.map(([, read]) => read()));
    results.forEach((r, i) =>
      r.status === "fulfilled" ? warmed++ : failed.push(`${reads[i][0]}: ${String(r.reason)}`),
    );
  };
  await run([
    ["standings", getStandings],
    ["players", getAllPlayers],
  ]);
  // One day after another, and the league's numbers first: they check the season's box scores (30 ESPN
  // schedules when cold), which the others then find in the cache instead of each checking at once.
  // Pages read the numbers for the reader's own day, which is part of the cache key: warm every day it is now.
  for (const day of daysAnywhere(new Date())) {
    await run([[`league ${day}`, () => leagueStats("regular", "season", day)]]);
    await run([
      [`profiles ${day}`, () => profileStats(day)],
      [`records ${day}`, () => getRecords(day)],
      [`salaries ${day}`, () => seasonSalaries(currentSeasonEnd(day), day)],
    ]);
  }
  if (failed.length) console.error("Warming the cache failed for", failed);
  return Response.json(
    { ok: failed.length === 0, warmed, failed, ms: Date.now() - started },
    { status: failed.length ? 500 : 200, headers: { "cache-control": "no-store" } },
  );
}

export { handle as GET, handle as POST };

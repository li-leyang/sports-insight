/**
 * The live windows in the database (supabase/migrations/0020_live_windows.sql): every schedule tick works them
 * out from the games people cover (as the Prep tab lists them: my_games, read back from the team schedules) and
 * stores the ones ahead; the trade cards (`liveBusyUntil`) and the takes job (scripts/digest-takes.mts, on GitHub) ask
 * `live_busy_until`, which answers only when the window on now ends.
 */
import "server-only";

import { z } from "zod";
import { gamesOf } from "@/features/calendar/my-games";
import type { Writer } from "@/features/brief/store";
import { getGameClock } from "@/lib/espn/client";
import { scheduledClock } from "@/lib/espn/mappers";
import { busyUntil, liveWindows, mayMatter, windowSettings } from "./live-window";

/** Games tipping off within this are read fresh from ESPN, as are those already on or just over. */
const FRESH_AHEAD_MS = 3 * 3_600_000;

async function rpc(w: Writer, name: string, args: Record<string, unknown> = {}): Promise<unknown> {
  const { data, error } = await w.db.rpc(name as never, { token: w.token, ...args } as never);
  if (error) throw new Error(`Live windows: ${name} failed: ${JSON.stringify(error)}`);
  return data;
}

const refs = z.array(z.object({ game_id: z.string(), team_id: z.string() }));

export interface LiveWindowsResult {
  /** Covered games that may have a window soon, and how many of them were read fresh. */
  games: number;
  fresh: number;
  windows: number;
  busyUntil?: string;
}

/** Works out and stores the windows ahead; throws when it can't, so the tick shows it. */
export async function updateLiveWindows(w: Writer, now = Date.now()): Promise<LiveWindowsResult> {
  const settings = windowSettings();
  const covered = refs.parse(await rpc(w, "covered_game_refs"));
  const games = (await gamesOf(covered.map((r) => ({ gameId: r.game_id, teamId: r.team_id })))).filter((g) =>
    mayMatter(g.date, now, settings),
  );
  let fresh = 0;
  const clocks = await Promise.all(
    games.map(async (game) => {
      const scheduled = scheduledClock(game);
      if (Date.parse(game.date) - now > FRESH_AHEAD_MS) return scheduled;
      // The schedule's status may be hours old: the game's own summary says whether it is on, over or called off.
      const clock = await getGameClock(game.id).catch((error: unknown) => {
        console.error(`Live windows: reading game ${game.id} failed; going by its schedule`, error);
        return undefined;
      });
      if (clock) fresh++;
      return clock ?? scheduled;
    }),
  );
  const windows = liveWindows(clocks, now, settings);
  await rpc(w, "set_live_windows", { windows });
  return { games: games.length, fresh, windows: windows.length, busyUntil: busyUntil(windows, now) };
}

/** When the live window on now ends, or undefined when none is. */
export async function liveBusyUntil(w: Writer): Promise<string | undefined> {
  return (
    z
      .string()
      .nullable()
      .parse(await rpc(w, "live_busy_until")) ?? undefined
  );
}

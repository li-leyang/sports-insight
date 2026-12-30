import "server-only";

import { connection } from "next/server";
import { cache } from "react";
import { getMyGames } from "@/features/calendar/my-games";
import { getAllowedUser } from "@/lib/auth";
import { getGame, getScoreboard } from "@/lib/espn/client";
import { dayInZone } from "@/lib/format";
import type { Game } from "@/lib/nba/types";
import { createClient } from "@/lib/supabase/server";
import { MONOLOGUE_LENGTHS, TONES, type MonologueLength, type Tone } from "./inputs";
import { isMissingSchema, modelOf, statusOf, type PrepStatus } from "./store";
import { isAhead, isOver, pickFocus, prepState, type PrepState } from "./tab-model";

/** One of her preps as the Prep tab lists it: no text, just what a row shows. */
export interface PrepListItem {
  id: string;
  gameId: string;
  createdAt: string;
  status: PrepStatus;
  length: MonologueLength;
  tone: Tone;
  model?: string;
}

export interface Library {
  /** Her preps by game, each newest first. */
  byGame: Map<string, PrepListItem[]>;
  /** Each prep's game. */
  gameOf: Map<string, string>;
}

/** The newest preps the tab reads; years of games, well within what one person writes. */
const MAX_PREPS = 1000;

/**
 * Every prep she has written, newest first, without their text. `undefined` when the feature can't be used
 * (signed out, or Supabase not configured), "not_set_up" before the migration has run.
 */
export const getLibrary = cache(async (): Promise<Library | "not_set_up" | undefined> => {
  const [user, supabase] = await Promise.all([getAllowedUser(), createClient()]);
  if (!user || !supabase) return undefined;
  const { data, error } = await supabase
    .from("pregame_preps")
    .select("id, game_id, created_at, status, provider, model, length:inputs->>length, tone:inputs->>tone")
    .order("created_at", { ascending: false })
    .limit(MAX_PREPS);
  if (isMissingSchema(error)) return "not_set_up";
  if (error) throw new Error(`Reading preps failed: ${error.message}`);
  const now = Date.now();
  const byGame = new Map<string, PrepListItem[]>();
  const gameOf = new Map<string, string>();
  for (const row of data) {
    const item: PrepListItem = {
      id: row.id,
      gameId: row.game_id,
      createdAt: row.created_at,
      status: statusOf(row, now),
      length: [...MONOLOGUE_LENGTHS, "all" as const].find((l) => l === row.length) ?? "2:30",
      tone: TONES.find((t) => t === row.tone) ?? "studio",
      model: modelOf(row).model,
    };
    byGame.set(row.game_id, [...(byGame.get(row.game_id) ?? []), item]);
    gameOf.set(row.id, row.game_id);
  }
  return { byGame, gameOf };
});

/** The league's games over the next week, in order: what the tab offers when she covers none. */
const getLeagueAhead = cache(async (): Promise<Game[]> => {
  await connection();
  const now = Date.now();
  // ESPN's scoreboard days are US Eastern.
  const days = Array.from({ length: 7 }, (_, i) =>
    dayInZone(new Date(now + i * 86_400_000), "America/New_York").replaceAll("-", ""),
  );
  const boards = await Promise.all(days.map((d) => getScoreboard(d).catch(() => [] as Game[])));
  const seen = new Set<string>();
  return boards
    .flat()
    .filter((g) => isAhead(g, now) && !seen.has(g.id) && seen.add(g.id))
    .sort((a, b) => a.date.localeCompare(b.date));
});

/** Preps written this recently may be for a game still ahead that she doesn't cover; older ones are long over. */
const RECENT_MS = 30 * 86_400_000;

/** How many games the tab lists after the one it centers on. */
const COMING_UP = 4;

export interface TabGame {
  game: Game;
  preps: PrepListItem[];
  /** On her calendar (my_games); otherwise from the NBA schedule, or a game she prepped from its page. */
  covered: boolean;
  state: PrepState;
}

export interface Focus {
  /** The game the tab centers on, or undefined when there is none ahead at all (the off-season). */
  focus?: TabGame & { source: "asked" | "covered" | "league" };
  /** The games after it: her covered ones and any others she has prepped, or the league's when she covers none. */
  comingUp: TabGame[];
  /** Whether she covers any game still ahead. */
  coversAny: boolean;
  library: Library | "not_set_up" | undefined;
  /** When a prep was asked for whose game is over: it lives in the archive. */
  archived?: string;
}

/**
 * The game the Prep tab centers on and the ones after it. `askedPrep` (a prep just written or opened) names its
 * game; `askedGame` is a game picked from the list. Cached per request: the card and the prep body share it.
 */
export const getFocus = cache(async (askedGame?: string, askedPrep?: string): Promise<Focus> => {
  await connection();
  const now = Date.now();
  const [library, mine] = await Promise.all([getLibrary(), getMyGames()]);
  const lib = typeof library === "object" ? library : undefined;
  const coveredIds = new Set(mine.map((g) => g.id));
  const covered = mine.filter((g) => isAhead(g, now));
  const askedId =
    (askedPrep && lib?.gameOf.get(askedPrep)) || (askedGame && /^\d{1,20}$/.test(askedGame) ? askedGame : undefined);
  // Games she prepped lately that aren't on her calendar may still be ahead: read them to list them too.
  const recent = lib
    ? [...lib.byGame.entries()]
        .filter(([id, preps]) => !coveredIds.has(id) && now - Date.parse(preps[0].createdAt) < RECENT_MS)
        .map(([id]) => id)
    : [];
  const [asked, others, league] = await Promise.all([
    askedId ? (mine.find((g) => g.id === askedId) ?? getGame(askedId).catch(() => null)) : undefined,
    Promise.all(recent.map((id) => getGame(id).catch(() => null))),
    covered.length > 0 ? ([] as Game[]) : getLeagueAhead(),
  ]);
  const prepsOf = (id: string) => lib?.byGame.get(id) ?? [];
  const tabGame = (game: Game): TabGame => ({
    game,
    preps: prepsOf(game.id),
    covered: coveredIds.has(game.id),
    state: prepState(prepsOf(game.id), now),
  });
  const picked = pickFocus(asked ?? undefined, covered, league, now);
  const archived = askedPrep && asked && isOver(asked) ? askedPrep : undefined;
  const prepped = others.filter((g): g is Game => g !== null && isAhead(g, now));
  const rest = (covered.length > 0 ? [...covered, ...prepped] : [...league, ...prepped])
    .filter((g, i, all) => g.id !== picked?.game.id && all.findIndex((x) => x.id === g.id) === i)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, COMING_UP);
  return {
    focus: picked && { ...tabGame(picked.game), source: picked.source },
    comingUp: rest.map(tabGame),
    coversAny: covered.length > 0,
    library,
    archived,
  };
});

export interface ArchiveRow {
  gameId: string;
  /** Null when ESPN no longer knows the game. */
  game: Game | null;
  /** Tip-off, or the newest prep's time when the game is unknown: what the archive sorts and groups by. */
  date: string;
  preps: PrepListItem[];
}

/**
 * Her preps for games that are over, one row per game. Nothing is ever removed: a game ESPN can't find any more
 * stays, under the time of its prep. A game that can't be read right now is left out until it can.
 */
export async function getArchive(): Promise<ArchiveRow[] | "not_set_up" | undefined> {
  const library = await getLibrary();
  if (typeof library !== "object") return library;
  const ids = [...library.byGame.keys()];
  const games = await Promise.all(ids.map((id) => getGame(id).catch(() => "error" as const)));
  return ids.flatMap((gameId, i): ArchiveRow[] => {
    const game = games[i];
    const preps = library.byGame.get(gameId) ?? [];
    if (game === "error" || (game && !isOver(game))) return [];
    return [{ gameId, game, date: game?.date ?? preps[0].createdAt, preps }];
  });
}

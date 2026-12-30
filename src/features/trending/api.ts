/**
 * NBA hot topics across platforms: each platform's hot list (sources.ts), its NBA entries found by the
 * matcher (match.ts) and tagged with the teams and players they name.
 */
import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { allTimePlayers } from "@/features/players/all-time";
import { nicknamedPlayers, nicknames, regionalNames } from "@/features/nicknames";
import { coachingStaff } from "@/features/teams/coaches";
import { teamExtra } from "@/i18n/names";
import { playerZhName } from "@/i18n/player-names";
import { getAllPlayers, getBoxScore, getScoreboard, getTeams } from "@/lib/espn/client";
import { dayInZone } from "@/lib/format";
import type { Game } from "@/lib/nba/types";
import { quoteOf } from "./digest";
import { lexicon, matchNba, type Term } from "./match";
import { PLATFORMS, type PlatformId } from "./platforms";
import { readable, readHotList, type HotEntry } from "./sources";
import { aboutAGame, type StoryLine, storyGame, storyLines } from "./story";
import { nbaTerms, type PlayerNames } from "./terms";

export interface TrendItem extends HotEntry {
  /** Stable across refreshes while the entry stays on the list: the platform and title. */
  key: string;
  teams: string[];
  players: string[];
  /** Players named only as who is speaking ("麦迪：库里从未有过..."): the entry quotes them, it isn't about them. */
  speakers?: string[];
}

export interface PlatformTrends {
  platform: PlatformId;
  /** Undefined when the list couldn't be read. */
  fetchedAt?: string;
  /** Entries read, NBA or not. */
  total: number;
  items: TrendItem[];
}

/** The names to look for: today's rosters and head coaches, and the stars fans still call by nickname. */
export async function terms(): Promise<Term[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("trending-terms");
  const [teams, rostered] = await Promise.all([getTeams(), getAllPlayers()]);
  const history = allTimePlayers();
  const fame = new Map(history.map((p) => [p.id, p.fame]));
  const both = (kind: "team" | "player", id: string) => [...nicknames(kind, id, "en"), ...nicknames(kind, id, "zh")];
  const people = new Map<string, PlayerNames>();
  const add = (id: string, name: string, current: boolean) =>
    people.set(id, { id, name, zh: playerZhName(id), fame: fame.get(id) ?? 0, nicknames: both("player", id), current });
  for (const p of rostered) add(p.id, p.name, true);
  for (const p of nicknamedPlayers()) if (!people.has(p.id)) add(p.id, p.name, false);
  return nbaTerms(
    teams.flatMap((t) => {
      const extra = teamExtra(t.id);
      if (!extra) return [];
      const head = coachingStaff(t.id, undefined).head;
      return [
        {
          id: t.id,
          name: t.name,
          enShort: t.shortName,
          zh: extra.zh,
          zhShort: extra.zhShort,
          nicknames: [...both("team", t.id), ...regionalNames(t.id)],
          coach: head && { name: head.name, zh: head.zh },
        },
      ];
    }),
    [...people.values()],
    history,
  );
}

/**
 * A platform's NBA entries, found once a minute or so (`cacheLife("minutes")`) however many readers ask, and
 * in the shared cache, so serverless instances share them too: the sites see at most one request a minute from
 * us, and matching runs once per list. A failure throws and isn't
 * cached, so the next reader tries again.
 */
async function nbaEntries(platform: PlatformId): Promise<Required<PlatformTrends>> {
  "use cache: remote";
  cacheLife("minutes");
  cacheTag("trending", `trending-${platform}`);
  const [list, names] = await Promise.all([readHotList(platform), terms()]);
  const lex = lexicon(names);
  const onBoard = Boolean(PLATFORMS[platform].nbaBoard);
  const items = list.entries.flatMap((entry) => {
    const found = matchNba(entry.title, lex, onBoard, [entry.detail, entry.context].filter(Boolean).join(" | "));
    if (!found) return [];
    // Who speaks isn't who it is about: "麦迪：库里从未有过浓眉这样的内线" is about Curry and Davis.
    const quote = quoteOf(entry.title);
    const said = quote.speaker ? matchNba(quote.said, lex, true) : undefined;
    const speakers = said ? found.players.filter((p) => !said.players.includes(p)) : [];
    return [{ ...entry, key: `${platform}:${entry.title}`, ...found, ...(speakers.length && { speakers }) }];
  });
  return { platform, fetchedAt: list.fetchedAt, total: list.entries.length, items };
}

/** Every platform's NBA entries; a platform that can't be read right now comes back empty, not as an error. */
export async function getTrending(wanted: PlatformId[]): Promise<PlatformTrends[]> {
  // Lists that need credentials (Reddit) aren't asked for until they are set.
  const platforms = wanted.filter(readable);
  const lists = await Promise.allSettled(platforms.map(nbaEntries));
  return platforms.map((platform, i) => {
    const result = lists[i];
    if (result.status === "fulfilled") return result.value;
    console.error(`Trending: ${platform} unavailable`, result.reason);
    return { platform, total: 0, items: [] };
  });
}

/** When, where and how: the game behind a story, and the named players' lines once it is over. */
export interface Story {
  game: Game;
  lines: StoryLine[];
}

/** Yesterday's, today's and tomorrow's games (US Eastern days, ESPN's), with live scores. */
async function gamesAround(now: number): Promise<Game[]> {
  const days = [-1, 0, 1].map((d) => dayInZone(new Date(now + d * 24 * 60 * 60 * 1000), "America/New_York"));
  const boards = await Promise.allSettled(days.map((day) => getScoreboard(day.replaceAll("-", ""))));
  return boards.flatMap((b) => (b.status === "fulfilled" ? b.value : []));
}

/**
 * The story behind each entry, by its key: the game of the teams it names (or the teams of the players it
 * names), around now. Entries with no such game have none.
 */
export async function getStories(lists: PlatformTrends[]): Promise<Map<string, Story>> {
  await connection(); // "around now" depends on the current time
  const now = Date.now();
  const [rostered, games] = await Promise.all([getAllPlayers(), gamesAround(now)]);
  const teamOf = new Map(rostered.map((p) => [p.id, p.teamId]));
  const boxes = new Map<string, ReturnType<typeof getBoxScore>>();
  // Only finished games have box scores, and only stories naming players need them.
  const box = (game: Game, players: string[]) => {
    if (game.state !== "post" || players.length === 0) return Promise.resolve(undefined);
    if (!boxes.has(game.id))
      boxes.set(
        game.id,
        getBoxScore(game.id).catch(() => undefined),
      );
    return boxes.get(game.id)!;
  };
  const stories = await Promise.all(
    lists
      .flatMap((l) => l.items.map((item) => ({ item, platform: l.platform })))
      .map(async ({ item, platform }) => {
        // X's trends are names alone, and a name trends because of a game; elsewhere the headline says so.
        const context = [item.detail, item.context].filter(Boolean).join(" ");
        if (platform !== "x" && !aboutAGame(item.title, context)) return undefined;
        const teams = [...item.teams, ...item.players.flatMap((id) => teamOf.get(id) ?? [])];
        const game = storyGame(teams, games, now);
        return game
          ? ([item.key, { game, lines: storyLines(item.players, await box(game, item.players)) }] as const)
          : undefined;
      }),
  );
  return new Map(stories.filter((s) => s !== undefined));
}

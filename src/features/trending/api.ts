/**
 * NBA hot topics across platforms: each platform's hot list (sources.ts), its NBA entries found by the
 * matcher (match.ts) and tagged with the teams and players they name.
 */
import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { allTimePlayers } from "@/features/players/all-time";
import { nicknamedPlayers, nicknames, regionalNames } from "@/features/nicknames";
import { coachingStaff } from "@/features/teams/coaches";
import { teamExtra } from "@/i18n/names";
import { playerZhName } from "@/i18n/player-names";
import { getAllPlayers, getTeams } from "@/lib/espn/client";
import { lexicon, matchNba, type Term } from "./match";
import { PLATFORMS, type PlatformId } from "./platforms";
import { readHotList, type HotEntry } from "./sources";
import { nbaTerms, type PlayerNames } from "./terms";

export interface TrendItem extends HotEntry {
  /** Stable across refreshes while the entry stays on the list: the platform and title. */
  key: string;
  teams: string[];
  players: string[];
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
async function terms(): Promise<Term[]> {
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
 * A platform's NBA entries, found once a minute or so (`cacheLife("minutes")`) however many readers ask: the
 * sites see at most one request a minute from us, and matching runs once per list. A failure throws and isn't
 * cached, so the next reader tries again.
 */
async function nbaEntries(platform: PlatformId): Promise<Required<PlatformTrends>> {
  "use cache";
  // Reddit's public feed is rate-limited hard: every five minutes.
  if (platform === "reddit") cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  else cacheLife("minutes");
  cacheTag("trending", `trending-${platform}`);
  const [list, names] = await Promise.all([readHotList(platform), terms()]);
  const lex = lexicon(names);
  const onBoard = Boolean(PLATFORMS[platform].nbaBoard);
  const items = list.entries.flatMap((entry) => {
    const found = matchNba(entry.title, lex, onBoard, [entry.detail, entry.context].filter(Boolean).join(" | "));
    return found ? [{ ...entry, key: `${platform}:${entry.title}`, ...found }] : [];
  });
  return { platform, fetchedAt: list.fetchedAt, total: list.entries.length, items };
}

/** Every platform's NBA entries; a platform that can't be read right now comes back empty, not as an error. */
export async function getTrending(platforms: PlatformId[]): Promise<PlatformTrends[]> {
  const lists = await Promise.allSettled(platforms.map(nbaEntries));
  return platforms.map((platform, i) => {
    const result = lists[i];
    if (result.status === "fulfilled") return result.value;
    console.error(`Trending: ${platform} unavailable`, result.reason);
    return { platform, total: 0, items: [] };
  });
}

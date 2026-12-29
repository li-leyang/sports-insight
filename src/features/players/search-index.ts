import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import type { Locale } from "@/i18n/config";
import { normalizeName, positionName, teamExtra } from "@/i18n/names";
import { playerZhName } from "@/i18n/player-names";
import { getAllPlayers, getTeams } from "@/lib/espn/client";
import type { PlayerSummary, Team } from "@/lib/nba/types";
import { searchNicknames } from "@/features/nicknames";
import { allTimePlayer } from "./all-time";
import type { SearchEntry } from "./search";

export function buildSearchIndex(players: PlayerSummary[], teams: Team[], locale: Locale): SearchEntry[] {
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const teamEntries: SearchEntry[] = teams.map((t) => {
    const extra = teamExtra(t.id);
    return {
      kind: "team",
      id: t.id,
      label: locale === "zh" && extra ? extra.zh : t.name,
      detail: t.abbreviation,
      image: t.logo,
      keys: [t.name, t.abbreviation, extra?.zh, extra?.zhShort, ...searchNicknames("team", t.id)]
        .filter(Boolean)
        .map((k) => normalizeName(k!))
        .join(" | "),
    };
  });
  const playerEntries: SearchEntry[] = players.map((p) => {
    const zh = playerZhName(p.id);
    const team = p.teamId ? teamById.get(p.teamId) : undefined;
    const extra = p.teamId ? teamExtra(p.teamId) : undefined;
    const teamLabel = team ? (locale === "zh" && extra ? extra.zhShort : team.shortName) : "";
    return {
      kind: "player",
      id: p.id,
      label: locale === "zh" && zh ? zh : p.name,
      detail: [teamLabel, p.position && positionName(p.position, locale)].filter(Boolean).join(" · "),
      image: p.headshot,
      fame: allTimePlayer(p.id)?.fame,
      keys: [p.name, zh, ...searchNicknames("player", p.id)]
        .filter(Boolean)
        .map((k) => normalizeName(k!))
        .join(" | "),
    };
  });
  return [...teamEntries, ...playerEntries];
}

/**
 * The search box's entries for a locale, in the shared cache and refreshed with the rosters (hourly), so a
 * request reads one entry instead of building the index from every roster again.
 */
export async function searchIndex(locale: Locale): Promise<SearchEntry[]> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag("search-index");
  const [players, teams] = await Promise.all([getAllPlayers(), getTeams()]);
  return buildSearchIndex(players, teams, locale);
}

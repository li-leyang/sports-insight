/**
 * The NBA matcher's names (match.ts) built from the repo's data files alone, for code that runs outside the app
 * (the takes job, scripts/digest-takes.mts) and for the unit tests. The app builds them from ESPN's live rosters
 * (trending/api.ts); here ESPN's full team names stand in as "LAL Lakers" and the salary list for the rosters,
 * which the Datasets job keeps to the day.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildZhNames, type ZhNames, zhNameData } from "@/i18n/zh-names";
import { type Lexicon, lexicon } from "./match";
import { nbaTerms, type PlayerNames, type TeamNames } from "./terms";

export interface OfflineNames {
  lex: Lexicon;
  /** A rostered player's team, by ESPN id. */
  teamOf: (playerId: string) => string | undefined;
  /** The site's Chinese names, for the takes' Chinese summaries (src/i18n/zh-names.ts). */
  names: ZhNames;
}

/** The names, from the data files under `dataDir` (the repo's data/). */
export function offlineLexicon(dataDir = "data"): OfflineNames {
  const read = (path: string) => JSON.parse(readFileSync(join(dataDir, path), "utf8"));
  const teamsFile: Record<string, { abbreviation: string; enShort: string; zh: string; zhShort: string }> =
    read("teams.json");
  const nicknames: {
    teams: Record<string, { en: string[]; zh: string[]; zhAlt?: string[] }>;
    players: Record<string, { name: string; en: string[]; zh: string[] }>;
  } = read("nicknames.json");
  const allTime: { id: string; en: string; zh?: string; fame: number }[] = read("players-all-time.json").players;
  const zhNames: Record<string, { en?: string; zh: string }> = read("players-zh.json").players;
  // The latest season's salary list: the league's players as of the last sync.
  const latest = readdirSync(join(dataDir, "salaries"))
    .filter((f) => /^\d{4}\.json$/.test(f))
    .sort()
    .at(-1);
  const listed: { id: string; name: string; team?: string }[] = latest ? read(`salaries/${latest}`).players : [];
  const coaches: Record<string, { team?: string; headCoach?: { name: string; zh?: string } }> =
    read("team-coaches.json").teams;

  const fame = new Map(allTime.map((p) => [p.id, p.fame]));
  const teams: TeamNames[] = Object.entries(teamsFile).map(([id, t]) => ({
    id,
    name: `${t.abbreviation} ${t.enShort}`,
    enShort: t.enShort,
    zh: t.zh,
    zhShort: t.zhShort,
    coach: coaches[id]?.headCoach,
    nicknames: [
      ...(nicknames.teams[id]?.en ?? []),
      ...(nicknames.teams[id]?.zh ?? []),
      ...(nicknames.teams[id]?.zhAlt ?? []),
    ],
  }));
  const people = new Map<string, PlayerNames>();
  const rostered = new Set(listed.map((p) => p.id));
  for (const p of [...listed, ...Object.entries(nicknames.players).map(([id, n]) => ({ id, name: n.name }))])
    if (!people.has(p.id))
      people.set(p.id, {
        current: rostered.has(p.id),
        id: p.id,
        name: p.name,
        zh: zhNames[p.id]?.zh ?? allTime.find((a) => a.id === p.id)?.zh,
        fame: fame.get(p.id) ?? 0,
        nicknames: [...(nicknames.players[p.id]?.en ?? []), ...(nicknames.players[p.id]?.zh ?? [])],
      });
  const team = new Map(listed.flatMap((p) => (p.team ? [[p.id, p.team] as const] : [])));
  const names = buildZhNames(
    zhNameData({
      rostered: zhNames,
      allTime,
      teams: teamsFile,
      coaches,
      nicknames: nicknames.teams,
      formerTeams: read("historical-teams-zh.json").teams,
    }),
  );
  return { lex: lexicon(nbaTerms(teams, [...people.values()], allTime)), teamOf: (id) => team.get(id), names };
}

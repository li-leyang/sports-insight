/**
 * The Trending matcher's names, built from the repo's data files as the app builds them (ESPN's full team names
 * stand in as "LAL Lakers"; the salary list stands in for today's rosters). Shared by the unit tests.
 */
import { readFileSync } from "node:fs";
import { lexicon } from "@/features/trending/match";
import { nbaTerms, type PlayerNames, type TeamNames } from "@/features/trending/terms";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const teamsFile: Record<string, { abbreviation: string; enShort: string; zh: string; zhShort: string }> =
  read("data/teams.json");
const nicknames: {
  teams: Record<string, { en: string[]; zh: string[]; zhAlt?: string[] }>;
  players: Record<string, { name: string; en: string[]; zh: string[] }>;
} = read("data/nicknames.json");
const allTime: { id: string; en: string; zh?: string; fame: number }[] = read("data/players-all-time.json").players;
const zhNames: Record<string, { zh: string }> = read("data/players-zh.json").players;
// The league's players, as the salary list has them, stand in for today's rosters.
const listed: { id: string; name: string }[] = read("data/salaries/2027.json").players;

const fame = new Map(allTime.map((p) => [p.id, p.fame]));
const coaches: Record<string, { headCoach?: { name: string; zh?: string } }> = read("data/team-coaches.json").teams;
const teams: TeamNames[] = Object.entries(teamsFile).map(([id, t]) => ({
  id,
  // ESPN has the full names; "LAL Lakers" stands in.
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
export const lex = lexicon(nbaTerms(teams, [...people.values()], allTime));

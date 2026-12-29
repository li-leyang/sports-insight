/**
 * Tags a take with the app's ESPN ids: the players and teams the model named, through the Trending matcher
 * (src/features/trending/match.ts), the same names the brief tags its stories with. Pure, unit tested in
 * tests/unit/takes-tag.test.ts.
 */
import { type Lexicon, matchNba } from "@/features/trending/match";

const unique = (ids: string[]) => [...new Set(ids)];

/**
 * The ids of the players and teams the model named. Each name is matched on its own as an NBA name (so "Heat" is
 * Miami); the summaries aren't searched, where an everyday word ("the heat of the moment", "magic") would count.
 * A name the matcher doesn't know (a reporter, a guest) gets no id.
 */
export function tagTake(
  take: { players: string[]; teams: string[] },
  lex: Lexicon,
): { players: string[]; teams: string[] } {
  const players = take.players.map((n) => matchNba(n, lex, true));
  const teams = take.teams.map((n) => matchNba(n, lex, true));
  return {
    // A player's name names only him ("LeBron James"), not a team; a team's name may carry its city's player.
    players: unique(players.flatMap((m) => m?.players ?? [])).slice(0, 8),
    teams: unique([...teams, ...players].flatMap((m) => m?.teams ?? [])).slice(0, 6),
  };
}

/** An episode's ids for the player and team pages: every take's, and the teams of the players named. */
export function episodeTags(
  takes: { players: string[]; teams: string[] }[],
  teamOf: (playerId: string) => string | undefined,
): { players: string[]; teams: string[] } {
  const players = unique(takes.flatMap((t) => t.players));
  return { players, teams: unique([...takes.flatMap((t) => t.teams), ...players.flatMap((p) => teamOf(p) ?? [])]) };
}

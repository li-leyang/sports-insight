/**
 * A team's roster as the team page lays it out: forwards, centers, then guards, each with its starters first
 * and then the rotation by minutes. Pure, unit tested in tests/unit/roster.test.ts.
 */

export type RosterGroup = "forward" | "center" | "guard" | "other";
const ORDER: RosterGroup[] = ["forward", "center", "guard", "other"];

/**
 * The group of an ESPN position, by its first part: "Forward-Center" plays forward, "Center-Forward" center,
 * "Point Guard" guard.
 */
export function positionGroup(position?: string): RosterGroup {
  const first = position?.split("-")[0] ?? "";
  if (/center/i.test(first)) return "center";
  if (/forward/i.test(first)) return "forward";
  if (/guard/i.test(first)) return "guard";
  return "other";
}

/**
 * The roster in groups, empty ones left out. Within a group: starters, then by minutes a game this season,
 * then by salary (for those who haven't played).
 */
export function rosterGroups<P extends { id: string; position?: string }>(
  players: P[],
  starters: Set<string>,
  minutes: (id: string) => number | undefined,
  salary: (p: P) => number | undefined,
): { group: RosterGroup; players: P[] }[] {
  const sorted = [...players].sort(
    (a, b) =>
      Number(starters.has(b.id)) - Number(starters.has(a.id)) ||
      (minutes(b.id) ?? -1) - (minutes(a.id) ?? -1) ||
      (salary(b) ?? 0) - (salary(a) ?? 0),
  );
  return ORDER.map((group) => ({ group, players: sorted.filter((p) => positionGroup(p.position) === group) })).filter(
    (g) => g.players.length > 0,
  );
}

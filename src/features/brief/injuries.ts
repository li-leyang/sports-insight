/**
 * ESPN's injury list between two reads: who was added, whose status moved (Questionable -> Out) and who came
 * off it. Pure, unit tested in tests/unit/brief-injuries.test.ts.
 */
import type { InjuryReport } from "@/lib/nba/types";
import type { InjuryChange, InjuryRow, NewsItem } from "./model";

export function injuryRow(r: InjuryReport): InjuryRow {
  return {
    playerId: r.playerId,
    teamId: r.teamId,
    name: r.name,
    status: r.status,
    injury: r.injury,
    detail: r.detail,
    side: r.side,
    returnDate: r.returnDate,
    comment: r.comment,
    reportedAt: r.date,
  };
}

/**
 * The changes from `before` to `after`, at `now`. With no earlier read (`before` undefined), none: the first
 * read is where changes start from, not a wave of them.
 */
export function injuryChanges(before: InjuryRow[] | undefined, after: InjuryRow[], now: string): InjuryChange[] {
  if (!before) return [];
  const was = new Map(before.map((r) => [r.playerId, r]));
  const is = new Map(after.map((r) => [r.playerId, r]));
  const changes: InjuryChange[] = [];
  for (const r of after) {
    const old = was.get(r.playerId);
    if (old?.status === r.status) continue;
    changes.push({
      playerId: r.playerId,
      teamId: r.teamId,
      name: r.name,
      from: old?.status,
      to: r.status,
      injury: r.injury,
      comment: r.comment,
      at: now,
    });
  }
  for (const r of before)
    if (!is.has(r.playerId))
      changes.push({ playerId: r.playerId, teamId: r.teamId, name: r.name, from: r.status, injury: r.injury, at: now });
  return changes;
}

/** How much a status keeps a player off the floor, for ordering: out for the season first, probable last. */
export const STATUS_ORDER = [
  "Out For Season",
  "Out",
  "Suspension",
  "Doubtful",
  "Questionable",
  "Day-To-Day",
  "Probable",
];

/** A change, as an item of its story: "Jonathan Kuminga (Shoulder): Day-To-Day -> Out". */
export function injuryItem(c: InjuryChange): NewsItem {
  const what = c.injury ? ` (${c.injury})` : "";
  return {
    id: `injury:${c.playerId}:${c.at}`,
    source: "espn-injuries",
    kind: "injury",
    topic: "injury",
    title: `${c.name}${what}: ${c.from ?? "Not listed"} -> ${c.to ?? "Cleared"}`,
    summary: c.comment,
    url: `https://www.espn.com/nba/player/_/id/${c.playerId}`,
    publishedAt: c.at,
    players: [c.playerId],
    teams: [c.teamId],
    reporter: c.comment ? reporterOfComment(c.comment) : undefined,
  };
}

/** ESPN's notes name who reported it: "..., Brad Rowland of the Locked On Podcast Network reports." */
export function reporterOfComment(comment: string): string | undefined {
  const m = /([A-Z][\w'.-]+(?: [A-Z][\w'.-]+){1,2})(?: of [^,]+?)? (?:reports|reported|relays|relayed|told)\b/.exec(
    comment,
  );
  return m?.[1];
}

/** When ESPN last updated one of these entries (ISO), if it says. */
export function lastReported(rows: Pick<InjuryRow, "reportedAt">[]): string | undefined {
  return rows
    .flatMap((r) =>
      r.reportedAt && !Number.isNaN(Date.parse(r.reportedAt)) ? [new Date(r.reportedAt).toISOString()] : [],
    )
    .sort()
    .at(-1);
}

/**
 * The injury list's teams in the order News shows them: the teams in her games of the next days first, then the
 * most recently updated, so the top of the list is what changed; then by name (`collator`'s language).
 */
export function orderInjuryTeams<T extends { id: string; name: string; updatedAt?: string }>(
  teams: T[],
  mine: ReadonlySet<string>,
  collator: string,
): T[] {
  return [...teams].sort(
    (a, b) =>
      Number(mine.has(b.id)) - Number(mine.has(a.id)) ||
      (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") ||
      a.name.localeCompare(b.name, collator),
  );
}

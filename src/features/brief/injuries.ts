/**
 * ESPN's injury list between two reads: who was added, whose status moved (Questionable -> Out) and who came
 * off it. Pure, unit tested in tests/unit/brief-injuries.test.ts.
 */
import { dayIn } from "@/features/calendar/model";
import type { Game, InjuryReport } from "@/lib/nba/types";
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

/** What a change did for her: newly listed, off the list, or a status that keeps him off more or less. */
export type ChangeKind = "listed" | "cleared" | "worse" | "better";

const severity = (status: string) => {
  const i = STATUS_ORDER.indexOf(status);
  return i === -1 ? STATUS_ORDER.length : i;
};

export function changeKind(from: string | undefined, to: string | undefined): ChangeKind {
  if (!from) return "listed";
  if (!to) return "cleared";
  return severity(to) < severity(from) ? "worse" : "better";
}

/**
 * Each player's change over the window, from his status before its first change to his status after its last,
 * newest first: Questionable -> Out -> Questionable within the window is no change, nor is listed and taken off
 * again (ESPN's list flickers). `changes` in any order, all since the window's start.
 */
export function netChanges(changes: InjuryChange[]): (InjuryChange & { kind: ChangeKind })[] {
  const byPlayer = new Map<string, InjuryChange[]>();
  for (const c of [...changes].sort((a, b) => a.at.localeCompare(b.at)))
    byPlayer.set(c.playerId, [...(byPlayer.get(c.playerId) ?? []), c]);
  return [...byPlayer.values()]
    .flatMap((list) => {
      const first = list[0];
      const last = list.at(-1)!;
      if (first.from === last.to) return [];
      // His injury and note as last reported (an injury taken off the list keeps the one he had).
      const net = { ...last, from: first.from, injury: last.injury ?? first.injury };
      return [{ ...net, kind: changeKind(net.from, net.to) }];
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}

/**
 * The games of hers Today lists injuries for: every covered game today (her time), and the next one after
 * today. In date order.
 */
export function coveredForToday<T extends Pick<Game, "id" | "date">>(games: T[], now: number, tz: string): T[] {
  const today = dayIn(new Date(now).toISOString(), tz);
  const sorted = [...games].sort((a, b) => a.date.localeCompare(b.date));
  const todays = sorted.filter((g) => dayIn(g.date, tz) === today);
  const next = sorted.find((g) => dayIn(g.date, tz) > today);
  return next ? [...todays, next] : todays;
}

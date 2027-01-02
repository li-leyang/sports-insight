/**
 * A player's career path: every team he was with, in order, with when and how he got there and left. Built from
 * three sources that each miss things: his moves in ESPN's transaction notes (src/features/transactions/moves.ts;
 * ESPN's notes from 2001 on, with gaps), his season-by-season rows (where he played, but not how he got there),
 * and his draft. The notes give the dates and the how; the rows fill in the stints the notes miss, and stints
 * the rows miss (a draft-night trade, a short stay without a game) come from the notes. What none of them says
 * stays unknown ("joined in 2017-18") rather than guessed. Pure, unit tested in tests/unit/career-path.test.ts.
 */
import type { JoinHow, LeaveHow, PlayerMove, StayHow } from "@/features/transactions/moves";
import type { Contract } from "@/features/transactions/parse";
import type { SeasonRow } from "@/lib/nba/types";

export type Arrival =
  | { how: "draft"; year: number; round: number; pick: number }
  /** `from`: the team he came from (ESPN id), when known. */
  | { how: JoinHow; from?: string; contract?: Contract }
  | { how: "unknown" };

/** `freeAgent`: he signed elsewhere in the offseason after his contract ran out (no note says he was let go). */
export type Departure = { how: LeaveHow | "freeAgent"; to?: string };

/** A new deal while he stayed: re-signed, extended, converted from a two-way contract, a second 10-day. */
export interface StintMove {
  date: string;
  how: StayHow;
  contract?: Contract;
}

export interface Stint {
  teamId: string;
  /** The team's names at the time, from his season rows, e.g. "Seattle SuperSonics" (today's name too). */
  names: string[];
  /** When he got there, `YYYY-MM-DD`, when a note or the draft says; a draft only gives the year. */
  start?: string;
  /** When he left, `YYYY-MM-DD`, when a note says. */
  end?: string;
  /** Season end years: the first and last he was with the team (from his rows, else from the dates). */
  firstSeason?: number;
  lastSeason?: number;
  arrival: Arrival;
  departure?: Departure;
  moves: StintMove[];
  /** His season rows with the team in this stint, oldest first. */
  rows: SeasonRow[];
  /** His team now. */
  current: boolean;
}

export interface CareerInput {
  /** Season-by-season rows, oldest first, as ESPN lists them (a traded season's teams in order). */
  seasons: SeasonRow[];
  /** His moves in the transaction notes, oldest first. */
  moves: PlayerMove[];
  /** His draft, with the franchise's ESPN id when known. */
  draft?: { year: number; round: number; pick: number; teamId?: string };
  /** On a roster now, and which. */
  currentTeamId?: string;
  active: boolean;
}

/**
 * The season (end year) a day falls in. The offseason starts after the Finals (the draft is in late June), so a
 * draft-night trade belongs to the next season; the 2019-20 season ran into October 2020 (the bubble).
 */
export function seasonOf(day: string): number {
  const year = Number(day.slice(0, 4));
  const monthDay = day.slice(5, 10);
  if (year === 2020) return monthDay >= "10-12" ? 2021 : 2020;
  return monthDay >= "06-20" ? year + 1 : year;
}

/** Waived and signed again by the same team within this many days: one stint, on a new contract. */
const SAME_STINT_DAYS = 45;
const TRADED: JoinHow[] = ["trade", "draftRights", "signAndTrade"];

const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

export function careerPath(input: CareerInput): Stint[] {
  const rows = input.seasons.filter((r) => r.team);
  let stints = fromMoves(input);
  stints = joinShortBreaks(stints);
  assignRows(stints, rows);
  stints = [...stints, ...inferred(rows, stints)];
  stints = ordered(stints, rows);
  stints = mergeSameTeam(stints);
  connect(stints, input.draft?.year);
  return finish(stints, input);
}

const blank = (teamId: string, arrival: Arrival, start?: string): Stint => ({
  teamId,
  names: [],
  start,
  arrival,
  moves: [],
  rows: [],
  current: false,
});

/** The stints the draft and the notes tell of, as he moved from team to team. */
function fromMoves({ moves, draft }: CareerInput): Stint[] {
  const stints: Stint[] = [];
  let open: Stint | undefined;
  const begin = (team: string, arrival: Arrival, start?: string) => {
    open = blank(team, arrival, start);
    stints.push(open);
    return open;
  };
  const close = (end?: string, departure?: Departure) => {
    if (open) Object.assign(open, { end, departure });
    open = undefined;
  };
  if (draft?.teamId)
    begin(draft.teamId, { how: "draft", year: draft.year, round: draft.round, pick: draft.pick }, `${draft.year}`);
  for (const m of [...moves].sort((a, b) => a.date.localeCompare(b.date))) {
    if (m.type === "join") {
      if (open?.teamId === m.team) {
        // Already there: his draft pick signing, or another 10-day.
        // A first-round pick's first contract is his rookie-scale deal, whatever the note calls it.
        const rookie = open.arrival.how === "draft" && open.arrival.round === 1 && !open.moves.length;
        const contract = rookie && !m.contract ? { type: "rookie" as const } : m.contract;
        if (m.how === "signed") open.moves.push({ date: m.date, how: "signed", contract });
        continue;
      }
      const traded = TRADED.includes(m.how);
      // A trade note that doesn't say where from: from the team he was on.
      const from = m.from ?? (traded && open ? open.teamId : undefined);
      // Traded from the team he was on: he left that day. Otherwise the notes don't say when he left.
      if (open && traded && from === open.teamId) close(m.date, { how: "trade", to: m.team });
      else close();
      begin(m.team, { how: m.how, from, contract: m.contract }, m.date);
    } else if (m.type === "leave") {
      if (open?.teamId !== m.team) {
        close();
        begin(m.team, { how: "unknown" });
      }
      close(m.date, { how: m.how, to: m.to });
    } else {
      if (open?.teamId !== m.team) {
        close();
        begin(m.team, { how: "unknown" });
      }
      open!.moves.push({ date: m.date, how: m.how, contract: m.contract });
    }
  }
  return stints;
}

/** Waived and signed again by the same team soon after (often onto a two-way deal): still one stint. */
function joinShortBreaks(stints: Stint[]): Stint[] {
  const out: Stint[] = [];
  for (const s of stints) {
    const last = out.at(-1);
    if (
      last &&
      last.teamId === s.teamId &&
      last.end &&
      s.start &&
      (last.departure?.how === "waived" || last.departure?.how === "released") &&
      daysBetween(last.end, s.start) <= SAME_STINT_DAYS &&
      s.arrival.how === "signed"
    ) {
      last.moves.push({ date: s.start, how: "signed", contract: s.arrival.contract }, ...s.moves);
      Object.assign(last, { end: s.end, departure: s.departure });
      continue;
    }
    out.push(s);
  }
  return out;
}

/** The seasons a stint from the notes can cover: from the season he arrived to the one he left. */
function bounds(stints: Stint[], i: number): [number, number] {
  const s = stints[i];
  const prevEnd = stints
    .slice(0, i)
    .map((p) => p.end ?? p.start)
    .filter(Boolean)
    .at(-1);
  const nextStart = stints
    .slice(i + 1)
    .map((n) => n.start ?? n.end)
    .filter(Boolean)[0];
  const lo = s.start ? seasonAt(s.start) : prevEnd ? seasonAt(prevEnd) : -Infinity;
  const hi = s.end ? seasonOf(s.end) : nextStart ? seasonAt(nextStart) : Infinity;
  return [lo, hi];
}

/** A draft stint's start is its year alone; it sorts before anything else that year (the draft is in June). */
const draftDay = (day: string) => (day.length === 4 ? `${day}-06-01` : day);
/** The season a day (or a draft year) leads into: a player drafted in 2018 starts in 2018-19. */
const seasonAt = (day: string) => (day.length === 4 ? Number(day) + 1 : seasonOf(day));

/** Gives each stint from the notes his season rows with that team in its seasons. */
function assignRows(stints: Stint[], rows: SeasonRow[]): void {
  const spans = stints.map((_, i) => bounds(stints, i));
  for (const row of rows) {
    const fits = stints
      .map((s, i) => ({ s, span: spans[i] }))
      .filter(({ s, span }) => s.teamId === row.team!.id && span[0] <= row.seasonYear && row.seasonYear <= span[1]);
    // Two stints with the team in one season (he left and came back): the later one.
    fits.at(-1)?.s.rows.push(row);
  }
}

/** Stints the notes miss: his rows no stint took, one stint per run of seasons with a team. */
function inferred(rows: SeasonRow[], stints: Stint[]): Stint[] {
  const taken = new Set(stints.flatMap((s) => s.rows));
  const out: Stint[] = [];
  let last: { stint: Stint; index: number } | undefined;
  rows.forEach((row, index) => {
    if (taken.has(row)) {
      last = undefined;
      return;
    }
    if (last && last.stint.teamId === row.team!.id && last.index === index - 1) last.stint.rows.push(row);
    else {
      const stint = blank(row.team!.id, { how: "unknown" });
      stint.rows.push(row);
      out.push(stint);
    }
    last = { stint: out.at(-1)!, index };
  });
  return out;
}

/**
 * Stints in time order. A stint's time is when it started, or for one the notes don't date, its first season:
 * the start of the season, or the middle for a team he went to during a season (not a season's first row).
 */
function ordered(stints: Stint[], rows: SeasonRow[]): Stint[] {
  const firstOfSeason = new Set<SeasonRow>();
  const seen = new Set<number>();
  for (const r of rows) if (!seen.has(r.seasonYear) && seen.add(r.seasonYear)) firstOfSeason.add(r);
  const key = (s: Stint): string => {
    if (s.start) return draftDay(s.start);
    const row = s.rows[0];
    if (row) return firstOfSeason.has(row) ? `${row.seasonYear - 1}-10-15` : `${row.seasonYear}-02-01`;
    return s.moves[0]?.date ?? s.end ?? "9999";
  };
  const index = (s: Stint) => (s.rows[0] ? rows.indexOf(s.rows[0]) : Infinity);
  return [...stints].sort((a, b) => key(a).localeCompare(key(b)) || index(a) - index(b));
}

/**
 * Next to each other with the same team and nothing saying he left in between (the notes miss how a stint began,
 * or how it ended): one stint.
 */
function mergeSameTeam(stints: Stint[]): Stint[] {
  const out: Stint[] = [];
  for (const s of stints) {
    const last = out.at(-1);
    if (last && last.teamId === s.teamId && (!last.departure || (s.arrival.how === "unknown" && !s.start))) {
      last.rows.push(...s.rows);
      last.moves.push(...s.moves);
      Object.assign(last, { end: s.end, departure: s.departure });
      continue;
    }
    out.push(s);
  }
  return out;
}

/** Each stint's end told by the next one's start, and the other way round. */
function connect(stints: Stint[], draftYear?: number): void {
  for (let i = 1; i < stints.length; i++) {
    const [a, b] = [stints[i - 1], stints[i]];
    if (b.arrival.how !== "draft" && b.arrival.how !== "unknown" && TRADED.includes(b.arrival.how)) {
      if (!b.arrival.from) b.arrival = { ...b.arrival, from: a.teamId };
      if (!a.departure && b.arrival.from === a.teamId) {
        a.departure = { how: "trade", to: b.teamId };
        a.end ??= b.start;
      }
    }
    if (b.arrival.how === "unknown" && a.departure?.how === "trade" && a.departure.to === b.teamId) {
      b.arrival = { how: "trade", from: a.teamId };
      b.start ??= a.end;
    }
    // Drafted by one team, never signed there, and with another before his first season: his draft rights were
    // traded (on draft night, or soon after), whether a note says so or only his first contract does.
    if (
      a.arrival.how === "draft" &&
      !a.rows.length &&
      !a.moves.length &&
      (!a.departure || a.departure.how === "trade") &&
      (b.arrival.how === "unknown" || b.arrival.how === "signed") &&
      draftYear !== undefined &&
      (b.start ? seasonOf(b.start) === draftYear + 1 : b.rows[0]?.seasonYear === draftYear + 1)
    ) {
      b.arrival = {
        how: "draftRights",
        from: a.teamId,
        contract: b.arrival.how === "signed" ? b.arrival.contract : undefined,
      };
      a.departure = { how: "trade", to: b.teamId };
    }
    // Signed elsewhere in the offseason with no note of him leaving: his contract had run out.
    if (!a.departure && b.arrival.how === "signed" && b.start && isOffseason(b.start)) {
      a.departure = { how: "freeAgent" };
      a.end ??= b.start;
    }
  }
}

const isOffseason = (day: string) => {
  const month = Number(day.slice(5, 7));
  return month >= 6 && month <= 10;
};

/** Seasons and names from the rows, and his current stint. */
function finish(stints: Stint[], { currentTeamId, active }: CareerInput): Stint[] {
  const out = stints.filter((s) => s.rows.length || s.start || s.end || s.moves.length);
  const last = out.at(-1);
  if (active && currentTeamId) {
    // Let go and still there: the note of his new deal is missing.
    if (last?.teamId === currentTeamId && (!last.departure || last.departure.how === "waived")) {
      last.current = true;
      last.departure = undefined;
    }
    // On a team no note or row shows him with yet (just signed, say): joined, but not known when.
    else out.push({ ...blank(currentTeamId, { how: "unknown" }), current: true });
  }
  for (const s of out) {
    s.rows.sort((a, b) => a.seasonYear - b.seasonYear);
    s.firstSeason = s.rows[0]?.seasonYear ?? (s.start ? seasonAt(s.start) : undefined);
    s.lastSeason = s.rows.at(-1)?.seasonYear ?? (s.end ? seasonOf(s.end) : s.firstSeason);
    s.firstSeason ??= s.lastSeason;
    s.names = [...new Set(s.rows.map((r) => r.team?.name).filter((n): n is string => Boolean(n)))];
  }
  return out;
}

/** His current stint: when and how he joined the team he is on. */
export function currentStint(path: Stint[]): Stint | undefined {
  return path.find((s) => s.current);
}

/** ESPN's draft codes of franchises that moved or were renamed: the Seattle SuperSonics are today's Thunder. */
const OLD_CODES: Record<string, string> = { SEA: "OKC", NJ: "BKN", NJN: "BKN", VAN: "MEM", NOH: "NO", NOK: "NO" };

/** The franchise (ESPN id) that drafted him, from ESPN's code in his draft line ("SEA", "GS"). */
export function draftTeamId(code: string, teams: { id: string; abbreviation: string }[]): string | undefined {
  const today = OLD_CODES[code] ?? code;
  return teams.find((t) => t.abbreviation === today)?.id;
}

/**
 * What the model is told about the game, as plain text in tagged blocks: the score and status, both box scores,
 * the moments the plays show (runs, lead changes, biggest leads, each scorer's quarters, the late buckets and the
 * flashpoints) and her sideline notes, stamped with when she typed them. Only what ESPN and she gave, so every
 * number in it can be checked; `knownNumbers` lists them for the answer's check. Pure, unit tested in
 * tests/unit/postgame-prompt.test.ts.
 */
import type { LiveGame, LivePlayerLine, LiveSide } from "@/lib/nba/types";
import { readMoments, type Moment } from "./moments";
import { numbersIn } from "./schema";

/** A sideline note as saved: what she typed and where the game stood. */
export interface StampedNote {
  body: string;
  period?: number;
  clock?: string;
  homeScore?: number;
  awayScore?: number;
  state: "pre" | "in" | "post";
}

/** The game as a question set was written against it, kept with the set. */
export interface Snapshot {
  state: "pre" | "in" | "post";
  period?: number;
  clock?: string;
  home: { id: string; abbreviation: string; score: number };
  away: { id: string; abbreviation: string; score: number };
  /** The latest scoring run, in words: "PHX 12-2 run, Q4 6:10-3:02". */
  run?: string;
}

/** "Q3", "OT", "2OT". */
export function periodName(period: number): string {
  return period <= 4 ? `Q${period}` : period === 5 ? "OT" : `${period - 4}OT`;
}

const at = (m: Moment) => `${periodName(m.period)} ${m.clock}`;

/** "Q4 3:12 · PHX 98-95 GSW" for a stamp; "before tip-off" without a period. */
export function stampText(
  note: Pick<StampedNote, "period" | "clock" | "homeScore" | "awayScore" | "state">,
  abbr: { home: string; away: string },
): string {
  if (note.state === "pre" || !note.period) return "before tip-off";
  const when = note.state === "post" ? "after the final" : `${periodName(note.period)} ${note.clock ?? ""}`.trim();
  if (note.homeScore === undefined || note.awayScore === undefined) return when;
  return `${when} · ${abbr.away} ${note.awayScore}-${note.homeScore} ${abbr.home}`;
}

const pct = (made: number, tries: number) => (tries ? `${Math.round((made / tries) * 100)}%` : "-");

function playerLine(p: LivePlayerLine, quarters?: number[]): string {
  const parts = [
    `${p.name} (id ${p.id}${p.jersey ? `, #${p.jersey}` : ""}${p.position ? `, ${p.position}` : ""}${p.starter ? ", starter" : ""})`,
    `${p.min} MIN`,
    `${p.pts} PTS`,
    `${p.reb} REB`,
    `${p.ast} AST`,
    `${p.stl} STL`,
    `${p.blk} BLK`,
    `${p.tov} TO`,
    `FG ${p.fgm}-${p.fga} (${pct(p.fgm, p.fga)})`,
    `3PT ${p.tpm}-${p.tpa}`,
    `FT ${p.ftm}-${p.fta}`,
    `+/- ${p.pm > 0 ? `+${p.pm}` : p.pm}`,
  ];
  const doubles = [p.pts, p.reb, p.ast, p.stl, p.blk].filter((n) => n >= 10).length;
  if (doubles >= 3) parts.push("triple-double");
  else if (doubles === 2) parts.push("double-double");
  if (quarters?.some((n) => n > 0))
    parts.push(`points by period: ${quarters.map((n, i) => `${periodName(i + 1)} ${n}`).join(", ")}`);
  return `- ${parts.join(" · ")}`;
}

function teamLine(side: LiveSide): string {
  const t = side.players.reduce(
    (a, p) => ({
      fgm: a.fgm + p.fgm,
      fga: a.fga + p.fga,
      tpm: a.tpm + p.tpm,
      tpa: a.tpa + p.tpa,
      reb: a.reb + p.reb,
      ast: a.ast + p.ast,
      stl: a.stl + p.stl,
      blk: a.blk + p.blk,
      tov: a.tov + p.tov,
    }),
    { fgm: 0, fga: 0, tpm: 0, tpa: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0 },
  );
  return `${side.abbreviation} team: FG ${t.fgm}-${t.fga} (${pct(t.fgm, t.fga)}), 3PT ${t.tpm}-${t.tpa} (${pct(t.tpm, t.tpa)}), ${t.reb} REB, ${t.ast} AST, ${t.stl} STL, ${t.blk} BLK, ${t.tov} TO`;
}

export interface GroundingInput {
  game: LiveGame;
  /** The teams to write a team set for, the one she interviews first. */
  teamIds: string[];
  /** Players to write a set for (her ticked players, on either team), by id. */
  playerIds: string[];
  notes: StampedNote[];
  /** The site's Chinese names of the game's players and teams, for the Chinese intents. */
  chineseNames?: { en: string; zh: string }[];
}

export interface Grounding {
  text: string;
  /** Every number the text has, for checking the questions. */
  known: Set<string>;
  snapshot: Snapshot;
  /** The players asked for that are in the box score (the rest haven't played: no set for them), with their team. */
  players: { id: string; teamId: string }[];
  /** The teams asked for that are in the game. */
  teams: { id: string; abbreviation: string }[];
}

/** The data block of the prompt at one moment, for the players and teams to write sets for. */
export function buildGrounding({ game, teamIds, playerIds, notes, chineseNames = [] }: GroundingInput): Grounding {
  const moments = readMoments(game);
  const sides = [game.away, game.home];
  const abbr = (id: string) => (id === game.home.teamId ? game.home.abbreviation : game.away.abbreviation);
  const nameOf = new Map(sides.flatMap((s) => s.players.map((p) => [p.id, p.name] as const)));
  const teamOf = new Map(sides.flatMap((s) => s.players.map((p) => [p.id, s] as const)));
  const asked = playerIds.filter((id) => teamOf.has(id));
  const teams = teamIds.filter((id) => sides.some((s) => s.teamId === id));
  // The teams written for (sets for the team or its players), the one she interviews first.
  const prepared = [...new Set([...teams, ...asked.map((id) => teamOf.get(id)!.teamId)])];
  const standing = (team: LiveSide) => {
    const opponent = team === game.home ? game.away : game.home;
    const margin = team.score - opponent.score;
    if (margin === 0) return "tied";
    if (game.state === "post") return margin > 0 ? `won by ${margin}` : `lost by ${-margin}`;
    return margin > 0 ? `leads by ${margin}` : `trails by ${-margin}`;
  };
  const sideOf = (id: string) => sides.find((s) => s.teamId === id)!;
  const status =
    game.state === "post"
      ? `Final${(game.period ?? 4) > 4 ? ` (${periodName(game.period!)})` : ""}`
      : game.state === "pre"
        ? "Not started"
        : game.betweenPeriods
          ? `End of ${periodName(game.period ?? 1)}`
          : `${periodName(game.period ?? 1)} ${game.clock ?? ""} left`.trim();

  const lines: string[] = [];
  lines.push("<game>");
  lines.push(`${game.away.name} (${game.away.abbreviation}) at ${game.home.name} (${game.home.abbreviation})`);
  lines.push(`Status: ${status}`);
  lines.push(`Score: ${game.away.abbreviation} ${game.away.score}, ${game.home.abbreviation} ${game.home.score}`);
  for (const s of sides) {
    if (s.periods.length)
      lines.push(`${s.abbreviation} by period: ${s.periods.map((n, i) => `${periodName(i + 1)} ${n}`).join(", ")}`);
  }
  for (const id of prepared) {
    const team = sideOf(id);
    lines.push(`Preparing: ${team.name} (${team.abbreviation}), who ${standing(team)}.`);
  }
  lines.push("</game>");

  // The prepared teams' full box scores; the other team's top 5 scorers, for context.
  const order = [...prepared.map(sideOf), ...sides.filter((s) => !prepared.includes(s.teamId))];
  for (const side of order) {
    const full = prepared.includes(side.teamId);
    lines.push("");
    lines.push(`<box_score team="${side.abbreviation}"${full ? ' preparing="yes"' : ""}>`);
    const players = full ? side.players : [...side.players].sort((a, b) => b.pts - a.pts).slice(0, 5);
    for (const p of players) lines.push(playerLine(p, moments.pointsByPeriod.get(p.id)));
    lines.push(teamLine(side));
    lines.push("</box_score>");
  }

  lines.push("");
  lines.push("<key_moments>");
  lines.push(`Lead changes: ${moments.leadChanges}. Ties: ${moments.ties}.`);
  for (const s of sides) {
    const lead = moments.biggestLead[s.teamId];
    lines.push(lead ? `${s.abbreviation} biggest lead: ${lead.lead} (${at(lead.at)})` : `${s.abbreviation} never led.`);
  }
  for (const run of moments.runs) {
    const who = run.scorers.map((x) => `${nameOf.get(x.playerId) ?? x.playerId} ${x.pts}`).join(", ");
    lines.push(
      `Run: ${abbr(run.teamId)} ${run.for}-${run.against}, ${at(run.start)} to ${at(run.end)}, from ${game.away.abbreviation} ${run.before.away}-${run.before.home} ${game.home.abbreviation} to ${run.after.away}-${run.after.home}${who ? ` (${who})` : ""}`,
    );
  }
  if (moments.late.length) {
    lines.push("Late-game plays (last 5 minutes of Q4 and overtime):");
    for (const p of moments.late) {
      lines.push(
        `- ${at(p)} ${p.text} (${game.away.abbreviation} ${p.awayScore}-${p.homeScore} ${game.home.abbreviation})`,
      );
    }
  }
  const flashpoints = moments.flashpoints.filter((p) => !moments.late.includes(p));
  if (flashpoints.length) {
    lines.push("Flashpoints:");
    for (const p of flashpoints) lines.push(`- ${at(p)} ${p.text}`);
  }
  lines.push("</key_moments>");

  lines.push("");
  lines.push("<sideline_notes>");
  if (notes.length) {
    for (const n of notes) {
      lines.push(`- [${stampText(n, { home: game.home.abbreviation, away: game.away.abbreviation })}] ${n.body}`);
    }
  } else lines.push("(none yet)");
  lines.push("</sideline_notes>");

  lines.push("");
  lines.push("<players>");
  if (asked.length) {
    for (const id of asked) lines.push(`- id ${id}: ${nameOf.get(id)}, ${teamOf.get(id)!.abbreviation}`);
  } else lines.push("(none: write the team sets only)");
  lines.push("</players>");

  lines.push("");
  lines.push("<team_sets>");
  if (teams.length) for (const id of teams) lines.push(`- ${abbr(id)}: ${sideOf(id).name}`);
  else lines.push("(none)");
  lines.push("</team_sets>");

  if (chineseNames.length) {
    lines.push("");
    lines.push("<chinese_names>");
    for (const n of chineseNames) lines.push(`${n.en} = ${n.zh}`);
    lines.push("</chinese_names>");
  }

  const text = lines.join("\n");
  const latest = moments.runs.at(-1);
  return {
    text,
    known: new Set(numbersIn(text)),
    snapshot: {
      state: game.state,
      period: game.period,
      clock: game.clock,
      home: { id: game.home.teamId, abbreviation: game.home.abbreviation, score: game.home.score },
      away: { id: game.away.teamId, abbreviation: game.away.abbreviation, score: game.away.score },
      ...(latest && {
        run: `${abbr(latest.teamId)} ${latest.for}-${latest.against} run, ${at(latest.start)} to ${at(latest.end)}`,
      }),
    },
    players: asked.map((id) => ({ id, teamId: teamOf.get(id)!.teamId })),
    teams: teams.map((id) => ({ id, abbreviation: abbr(id) })),
  };
}

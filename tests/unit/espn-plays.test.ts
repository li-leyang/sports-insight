import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gamesByPlayer, playerStats, withoutGarbage } from "@/features/stats/model";
import { mapBoxScore } from "@/lib/espn/mappers";
import { credits, isGarbageTime, readPlays, secondsLeft, withPlays } from "@/lib/espn/plays";
import { type RawPlay, rawGameSummary, rawPlay } from "@/lib/espn/schemas";

const fixture = (name: string) =>
  JSON.parse(readFileSync(join(__dirname, "../fixtures/espn", name), "utf8")) as unknown;

/** A play with only what's given; the rest as ESPN leaves it. */
const play = (over: Partial<Omit<RawPlay, "type">> & { type: string; people?: string[] }): RawPlay => {
  const { type, people = [], ...rest } = over;
  return rawPlay.parse({
    type: { text: type },
    period: { number: 1 },
    clock: { displayValue: "10:00" },
    participants: people.map((id) => ({ athlete: { id } })),
    ...rest,
  });
};
const teamOf = new Map([
  ["a1", "A"],
  ["a2", "A"],
  ["b1", "B"],
]);
const sum = (cs: ReturnType<typeof credits>) => cs.map((c) => `${c.player ?? c.team}:${c.stat}${c.n > 1 ? c.n : ""}`);

describe("reading plays", () => {
  it("credits shots, assists, blocks, steals, rebounds and fouls", () => {
    expect(
      sum(
        credits(
          play({
            type: "Pullup Jump Shot",
            people: ["a1", "a2"],
            shootingPlay: true,
            pointsAttempted: 3,
            scoringPlay: true,
            scoreValue: 3,
          }),
          teamOf,
        ),
      ),
    ).toEqual(["a1:fga", "a1:tpa", "a1:fgm", "a1:tpm", "a1:pts3", "a2:ast"]);
    expect(
      sum(
        credits(
          play({
            type: "Driving Layup Shot",
            text: "b1 blocks a1 's layup",
            people: ["a1", "b1"],
            shootingPlay: true,
            pointsAttempted: 2,
          }),
          teamOf,
        ),
      ),
    ).toEqual(["a1:fga", "b1:blk"]);
    expect(
      sum(credits(play({ type: "Bad Pass\nTurnover", text: "a1 bad pass (b1 steals)", people: ["a1", "b1"] }), teamOf)),
    ).toEqual(["a1:tov", "b1:stl"]);
    expect(
      sum(
        credits(
          play({
            type: "Free Throw - 1 of 2",
            people: ["b1"],
            shootingPlay: true,
            pointsAttempted: 1,
            scoringPlay: true,
            scoreValue: 1,
          }),
          teamOf,
        ),
      ),
    ).toEqual(["b1:fta", "b1:ftm", "b1:pts"]);
    expect(sum(credits(play({ type: "Defensive Rebound", people: ["b1"] }), teamOf))).toEqual(["b1:dreb", "b1:reb"]);
    // Team rebounds aren't in the box score, and technicals aren't personal fouls.
    expect(credits(play({ type: "Offensive Rebound", team: { id: "A" } }), teamOf)).toEqual([]);
    expect(sum(credits(play({ type: "Shooting Foul", people: ["a2"] }), teamOf))).toEqual(["a2:pf"]);
    expect(credits(play({ type: "Technical Foul", people: ["a2"] }), teamOf)).toEqual([]);
    // A turnover with no one named is the team's.
    expect(sum(credits(play({ type: "Shot Clock Turnover", team: { id: "B" } }), teamOf))).toEqual(["B:tov"]);
  });

  it("reads the clock", () => {
    expect(secondsLeft("11:43")).toBe(703);
    expect(secondsLeft("45.2")).toBe(45.2);
    expect(secondsLeft("0:00")).toBe(0);
  });

  it("calls garbage time as Cleaning the Glass does", () => {
    expect(isGarbageTime(4, 700, 25, 2)).toBe(true);
    expect(isGarbageTime(4, 700, 24, 0)).toBe(false);
    expect(isGarbageTime(4, 500, 20, 1)).toBe(true);
    expect(isGarbageTime(4, 300, 10, 2)).toBe(true);
    // Starters still out there, an earlier quarter, or overtime: not garbage time.
    expect(isGarbageTime(4, 300, 30, 3)).toBe(false);
    expect(isGarbageTime(3, 100, 40, 0)).toBe(false);
    expect(isGarbageTime(5, 100, 40, 0)).toBe(false);
  });
});

// Knicks at Pistons, November 2024: New York led by 30 going into the fourth and emptied the bench.
const raw = rawGameSummary.parse(fixture("summary-401704700.json"));
const game = mapBoxScore("401704700", raw)!;
const players = Object.fromEntries(game.teams.flatMap((t) => t.players.map((p) => [p.name, p])));

describe("a game's play-by-play", () => {
  it("follows who is on the floor, close to the box score's minutes", () => {
    const reading = readPlays(game, raw.plays);
    for (const p of game.teams.flatMap((t) => t.players))
      expect(Math.abs(reading.whole.get(p.id)!.min - p.min), p.name).toBeLessThanOrEqual(1);
    // And what everyone did adds up to the box score.
    for (const t of game.teams) expect(reading.teamWhole.get(t.id)!.pts).toBe(t.pts);
  });

  it("splits off garbage time: starters out of it, the deep bench only in it", () => {
    expect(players["Jalen Brunson"].garbage).toBeUndefined();
    expect(players["Jalen Brunson"].on!.min).toBeCloseTo(players["Jalen Brunson"].min, 0);
    expect(players["Tyler Kolek"].on).toBeUndefined();
    expect(players["Tyler Kolek"].garbage).toMatchObject({ pts: players["Tyler Kolek"].pts });
    for (const t of game.teams) {
      // Each player's garbage-time line adds up to the team's.
      expect(t.players.reduce((n, p) => n + (p.garbage?.pts ?? 0), 0)).toBe(t.garbage!.pts);
      expect(t.garbage!.min).toBeGreaterThan(20);
    }
  });

  it("records the stints of ten, which add up to the points outside garbage time", () => {
    expect(game.stints!.length).toBeGreaterThan(10);
    expect(game.stints!.every((s) => s.players.every((five) => five.length === 5))).toBe(true);
    game.teams.forEach((t, i) => expect(game.stints!.reduce((n, s) => n + s.pts[i], 0)).toBe(t.pts - t.garbage!.pts));
  });

  it("leaves the box score as it was when the plays lose track of the lineups", () => {
    const box = mapBoxScore("401704700", { ...raw, plays: [] })!;
    expect(box.teams[0].garbage).toBeUndefined();
    // Every substitution dropped: the starters never leave, so the bench's minutes don't add up.
    const shuffled = withPlays(
      box,
      raw.plays.filter((p) => p.type.text !== "Substitution"),
    );
    expect(shuffled).toBe(box);
  });
});

describe("a game without garbage time", () => {
  const clean = withoutGarbage(game);
  const after = Object.fromEntries(clean.teams.flatMap((t) => t.players.map((p) => [p.name, p])));

  it("takes garbage time off every line, and leaves out who only played then", () => {
    clean.teams.forEach((t, i) => {
      expect(t.pts).toBe(game.teams[i].pts - game.teams[i].garbage!.pts);
      expect(t.min).toBeCloseTo(game.teams[i].min - game.teams[i].garbage!.min, 5);
    });
    expect(after["Tyler Kolek"]).toBeUndefined();
    expect(after["Jalen Brunson"]).toMatchObject({ pts: 36, min: 31 });
    const mcBride = players["Miles McBride"];
    expect(after["Miles McBride"]).toMatchObject({ pts: mcBride.pts - mcBride.garbage!.pts });
  });

  it("gives ratings with a player on the floor and off it", () => {
    const stats = playerStats(gamesByPlayer([clean]).get(players["Jalen Brunson"].id)!)!;
    expect(stats.onOffGames).toBe(1);
    expect(stats.onPoss).toBeGreaterThan(stats.offPoss);
    // New York won the minutes Brunson played by plenty.
    expect(stats.onOrtg! - stats.onDrtg!).toBeGreaterThan(10);
  });
});

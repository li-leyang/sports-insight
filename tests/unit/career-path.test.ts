import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import allTime from "../../data/players-all-time.json";
import { careerPath, currentStint, draftTeamId, seasonOf, type Stint } from "@/features/players/career-path";
import { joinedText, teamNamer } from "@/features/players/career-text";
import { movesOf } from "@/features/transactions/moves";
import type { Resolvers } from "@/features/transactions/parse";
import { playerResolver, teamResolver } from "@/features/transactions/resolve";
import { createTranslator } from "@/i18n/translator";
import { en } from "@/i18n/messages/en";
import { zh } from "@/i18n/messages/zh";
import type { SeasonRow, Transaction } from "@/lib/nba/types";

const teams = (
  JSON.parse(readFileSync("tests/fixtures/espn/teams.json", "utf8")) as {
    sports: {
      leagues: {
        teams: {
          team: { id: string; location: string; name: string; abbreviation: string; shortDisplayName: string };
        }[];
      }[];
    }[];
  }
).sports[0].leagues[0].teams.map((t) => t.team);

const resolve: Resolvers = {
  player: playerResolver(
    [...allTime.players]
      .sort((a, b) => ((a as { to?: number }).to ?? 0) - ((b as { to?: number }).to ?? 0))
      .map((p) => ({ id: p.id, name: p.en, from: (p as { from?: number }).from, to: (p as { to?: number }).to })),
  ),
  team: teamResolver(teams),
};

const LAL = "13";
const BKN = "17";
const CLE = "5";
const MIA = "14";
const DAL = "6";
const ATL = "1";
const GS = "9";
const OKC = "25";
const MIN = "16";

/** A season row with the team (ESPN id) and games. */
const row = (seasonYear: number, team: string, games = 70): SeasonRow => ({
  season: `${seasonYear - 1}-${String(seasonYear).slice(2)}`,
  seasonYear,
  team: { id: team, abbreviation: team },
  stats: { gamesPlayed: String(games) },
});
const note = (date: string, teamId: string, text: string): Transaction => ({ date, teamId, note: text });

/** Stints as "team first-last arrival > departure", to read the shape at a glance. */
const shape = (path: Stint[]) =>
  path.map(
    (s) =>
      `${s.teamId} ${s.firstSeason}-${s.lastSeason} ${s.arrival.how}${"from" in s.arrival && s.arrival.from ? `<${s.arrival.from}` : ""}` +
      ` > ${s.departure ? `${s.departure.how}${s.departure.to ? `>${s.departure.to}` : ""}` : "-"}${s.current ? " *" : ""}`,
  );

describe("a player's moves in the notes", () => {
  it("read trades from either team's note, once", () => {
    const moves = movesOf(
      [
        note(
          "2024-12-29",
          BKN,
          "Acquired F Maxwell Lewis, G D'Angelo Russell and draft consideration from Los Angeles Lakers for G Shake Milton and F Dorian Finney-Smith.",
        ),
        note(
          "2024-12-29",
          LAL,
          "Acquired G Shake Milton and F Dorian Finney-Smith from Brooklyn in exchange for F Maxwell Lewis, G D'Angelo Russell and draft consideration.",
        ),
      ],
      "3136776",
      resolve,
    );
    expect(moves).toEqual([
      { type: "leave", date: "2024-12-29", team: LAL, how: "trade", to: BKN },
      { type: "join", date: "2024-12-29", team: BKN, how: "trade", from: LAL },
    ]);
  });

  it("read a sign-and-trade from both sides", () => {
    const text =
      "Signed G D'Angelo Russell to a four-year contract and traded him, G Treveon Graham and G Shabazz Napier to Golden State for F Kevin Durant and a protected first-round draft pick.";
    expect(movesOf([note("2019-07-08", BKN, text)], "3136776", resolve)).toEqual([
      { type: "leave", date: "2019-07-08", team: BKN, how: "trade", to: GS },
      { type: "join", date: "2019-07-08", team: GS, how: "signAndTrade", from: BKN },
    ]);
    expect(movesOf([note("2019-07-08", BKN, text)], "3202", resolve)).toEqual([
      { type: "leave", date: "2019-07-08", team: GS, how: "trade", to: BKN },
      { type: "join", date: "2019-07-08", team: BKN, how: "signAndTrade", from: GS },
    ]);
  });

  it("read a trade the parser can't finish", () => {
    const moves = movesOf(
      [
        note(
          "2020-02-06",
          MIN,
          "Acquired G D'Angelo Russell, G Jacob Evans and F Omari Spellman for G Andrew Wiggins and Minnesota's first-rounder and second-round 2021 draft picks, unless the first-rounder is in the top three.",
        ),
      ],
      "3136776",
      resolve,
    );
    expect(moves).toEqual([{ type: "join", date: "2020-02-06", team: MIN, how: "trade" }]);
  });

  it("tell signings, re-signings, extensions and conversions apart", () => {
    const moves = movesOf(
      [
        note("2017-07-13", LAL, "Signed G Alex Caruso to a two-way contract. Waived G David Nwaba."),
        note("2018-07-20", LAL, "Converted G Alex Caruso's contract to a standard NBA contract."),
        note("2019-07-07", LAL, "Re-signed G Alex Caruso."),
        note("2021-08-10", "4", "Signed G Alex Caruso."),
        note("2024-12-22", OKC, "Re-signed G Alex Caruso to a veteran extension."),
      ],
      "2991350",
      resolve,
    );
    expect(moves.map((m) => `${m.type}:${m.how}:${m.team}`)).toEqual([
      "join:signed:13",
      "stay:converted:13",
      "stay:reSigned:13",
      "join:signed:4",
      "stay:extension:25",
    ]);
  });

  it("leave out notes about someone else with his last name", () => {
    expect(movesOf([note("2023-07-01", LAL, "Signed G Bronny James.")], "1966", resolve)).toEqual([]);
  });
});

describe("career path", () => {
  it("follows a trade, dated from the notes", () => {
    const path = careerPath({
      seasons: [row(2023, MIN), row(2023, LAL, 17), row(2024, LAL), row(2025, LAL, 29), row(2025, BKN, 46)],
      moves: [
        { type: "join", date: "2023-02-09", team: LAL, how: "trade", from: MIN },
        { type: "stay", date: "2023-07-07", team: LAL, how: "reSigned" },
        { type: "leave", date: "2024-12-29", team: LAL, how: "trade", to: BKN },
        { type: "join", date: "2024-12-29", team: BKN, how: "trade", from: LAL },
      ],
      currentTeamId: BKN,
      active: true,
    });
    expect(shape(path)).toEqual([
      "16 2023-2023 unknown > trade>13",
      "13 2023-2025 trade<16 > trade>17",
      "17 2025-2025 trade<13 > - *",
    ]);
    expect(path[1]).toMatchObject({ start: "2023-02-09", end: "2024-12-29" });
    expect(path[1].moves).toEqual([{ date: "2023-07-07", how: "reSigned" }]);
    expect(path[1].rows.map((r) => r.seasonYear)).toEqual([2023, 2024, 2025]);
  });

  it("shows a draft-night trade the notes record", () => {
    const path = careerPath({
      seasons: [row(2019, OKC), row(2020, OKC)],
      draft: { year: 2018, round: 1, pick: 11, teamId: "30" },
      moves: [{ type: "join", date: "2018-06-21", team: OKC, how: "draftRights", from: "30" }],
      currentTeamId: OKC,
      active: true,
    });
    expect(shape(path)).toEqual(["30 2019-2019 draft > trade>25", "25 2019-2020 draftRights<30 > - *"]);
    expect(path[0].rows).toEqual([]);
    expect(path[1].start).toBe("2018-06-21");
  });

  it("works out a draft-night trade the notes miss from where he first played", () => {
    const path = careerPath({
      seasons: [row(2019, DAL), row(2020, DAL), row(2025, DAL, 22), row(2025, LAL, 28)],
      draft: { year: 2018, round: 1, pick: 3, teamId: ATL },
      moves: [
        { type: "stay", date: "2021-08-10", team: DAL, how: "extension", contract: { type: "rookieExtension" } },
        { type: "leave", date: "2025-02-02", team: DAL, how: "trade", to: LAL },
        { type: "join", date: "2025-02-02", team: LAL, how: "trade", from: DAL },
      ],
      currentTeamId: LAL,
      active: true,
    });
    expect(shape(path)).toEqual([
      "1 2019-2019 draft > trade>6",
      "6 2019-2025 draftRights<1 > trade>13",
      "13 2025-2025 trade<6 > - *",
    ]);
  });

  it("treats a first contract with another team in his draft summer as a draft-night trade", () => {
    const path = careerPath({
      seasons: [row(2024, OKC), row(2025, OKC)],
      draft: { year: 2023, round: 1, pick: 10, teamId: DAL },
      moves: [{ type: "join", date: "2023-07-07", team: OKC, how: "signed", contract: { type: "rookie" } }],
      currentTeamId: OKC,
      active: true,
    });
    expect(shape(path)).toEqual(["6 2024-2024 draft > trade>25", "25 2024-2025 draftRights<6 > - *"]);
    expect(path[1].arrival).toEqual({ how: "draftRights", from: DAL, contract: { type: "rookie" } });
  });

  it("keeps re-signing with the same team in one stint", () => {
    const path = careerPath({
      seasons: [row(2018, LAL), row(2019, LAL), row(2020, LAL), row(2021, LAL)],
      moves: [
        { type: "join", date: "2017-07-13", team: LAL, how: "signed", contract: { type: "twoWay" } },
        { type: "stay", date: "2019-07-07", team: LAL, how: "reSigned" },
        { type: "join", date: "2021-08-10", team: "4", how: "signed" },
      ],
      currentTeamId: "4",
      active: true,
    });
    expect(shape(path)).toEqual(["13 2018-2021 signed > freeAgent", "4 2022-2022 signed > - *"]);
    expect(path[0].moves).toEqual([{ date: "2019-07-07", how: "reSigned" }]);
  });

  it("keeps being waived and signed back soon after in one stint", () => {
    const path = careerPath({
      seasons: [row(2026, LAL, 40)],
      moves: [
        { type: "join", date: "2025-07-10", team: LAL, how: "signed" },
        { type: "leave", date: "2025-10-18", team: LAL, how: "waived" },
        { type: "join", date: "2025-10-21", team: LAL, how: "signed", contract: { type: "twoWay" } },
      ],
      currentTeamId: LAL,
      active: true,
    });
    expect(shape(path)).toEqual(["13 2026-2026 signed > - *"]);
    expect(path[0].moves).toEqual([{ date: "2025-10-21", how: "signed", contract: { type: "twoWay" } }]);
  });

  it("shows two stints with the same team apart", () => {
    const path = careerPath({
      seasons: [
        ...[2004, 2005, 2006, 2007, 2008, 2009, 2010].map((y) => row(y, CLE)),
        ...[2011, 2012, 2013, 2014].map((y) => row(y, MIA)),
        ...[2015, 2016, 2017, 2018].map((y) => row(y, CLE)),
        row(2019, LAL),
      ],
      draft: { year: 2003, round: 1, pick: 1, teamId: CLE },
      moves: movesOf(
        [
          note("2003-07-03", CLE, "Signed forward LeBron James, their first-round draft pick."),
          note(
            "2010-07-10",
            CLE,
            "Signed F LeBron James and traded him to Miami for two future first-round draft picks and two future second-round draft picks.",
          ),
          note("2014-07-11", CLE, "Agreed to terms with F LeBron James."),
          note("2016-08-12", CLE, "Signed F LeBron James to a three-year contract."),
          note("2018-07-09", LAL, "Signed F LeBron James."),
        ],
        "1966",
        resolve,
      ),
      currentTeamId: LAL,
      active: true,
    });
    expect(shape(path)).toEqual([
      "5 2004-2010 draft > trade>14",
      "14 2011-2014 signAndTrade<5 > freeAgent",
      "5 2015-2018 signed > freeAgent",
      "13 2019-2019 signed > - *",
    ]);
    expect(path[0].moves).toEqual([{ date: "2003-07-03", how: "signed", contract: { type: "rookie" } }]);
    expect(path[2].moves).toEqual([{ date: "2016-08-12", how: "signed", contract: { type: "standard", years: 3 } }]);
  });

  it("fills in stints the notes miss from his seasons, and his team now", () => {
    const path = careerPath({
      seasons: [row(2021, BKN), row(2022, BKN), row(2023, BKN, 39), row(2023, "21", 8), row(2024, "21")],
      moves: [{ type: "join", date: "2019-07-08", team: BKN, how: "signAndTrade", from: GS }],
      currentTeamId: "10",
      active: true,
    });
    expect(shape(path)).toEqual([
      "17 2021-2023 signAndTrade<9 > -",
      "21 2023-2024 unknown > -",
      "10 undefined-undefined unknown > - *",
    ]);
  });

  it("has no current team for a player off every roster", () => {
    const path = careerPath({
      seasons: [row(2020, GS)],
      moves: [{ type: "leave", date: "2020-11-20", team: GS, how: "waived" }],
      active: false,
    });
    expect(shape(path)).toEqual(["9 2020-2020 unknown > waived"]);
    expect(currentStint(path)).toBeUndefined();
  });
});

describe("career path words", () => {
  const stint = (s: Partial<Stint>): Stint => ({
    teamId: LAL,
    names: [],
    arrival: { how: "unknown" },
    moves: [],
    rows: [],
    current: true,
    ...s,
  });

  it("say when and how he joined his team", () => {
    const tZh = createTranslator(zh);
    const tEn = createTranslator(en);
    const signed = stint({ arrival: { how: "signed" }, start: "2023-07-06" });
    expect(joinedText(signed, teamNamer(teams, "zh"), "zh", tZh)).toBe("2023年7月 自由球员签约加盟");
    expect(joinedText(signed, teamNamer(teams, "en"), "en", tEn)).toBe("Signed as a free agent, Jul 2023");
    const traded = stint({ arrival: { how: "trade", from: DAL }, start: "2025-02-02" });
    expect(joinedText(traded, teamNamer(teams, "zh"), "zh", tZh)).toBe("2025年2月 交易加盟（来自独行侠）");
    const twoWay = stint({ arrival: { how: "signed", contract: { type: "twoWay" } }, start: "2021-08-03" });
    expect(joinedText(twoWay, teamNamer(teams, "zh"), "zh", tZh)).toBe("2021年8月 双向合同签约加盟");
    expect(
      joinedText(stint({ arrival: { how: "claimed" }, start: "2024-02-10" }), teamNamer(teams, "en"), "en", tEn),
    ).toBe("Claimed off waivers, Feb 2024");
    const drafted = stint({ arrival: { how: "draft", year: 2022, round: 1, pick: 2 }, start: "2022" });
    expect(joinedText(drafted, teamNamer(teams, "zh"), "zh", tZh)).toBe("2022年 选秀加盟（第1轮第2顺位）");
    expect(joinedText(stint({ firstSeason: 2025 }), teamNamer(teams, "zh"), "zh", tZh)).toBe("2024-25赛季起效力");
  });
});

describe("seasons and draft teams", () => {
  it("put the offseason, draft night included, in the next season", () => {
    expect(seasonOf("2025-02-06")).toBe(2025);
    expect(seasonOf("2025-06-25")).toBe(2026);
    expect(seasonOf("2025-07-06")).toBe(2026);
    expect(seasonOf("2020-08-15")).toBe(2020);
    expect(seasonOf("2020-11-20")).toBe(2021);
  });

  it("find the franchise of an old draft code", () => {
    expect(draftTeamId("SEA", teams)).toBe(OKC);
    expect(draftTeamId("NJ", teams)).toBe(BKN);
    expect(draftTeamId("GS", teams)).toBe(GS);
    expect(draftTeamId("XYZ", teams)).toBeUndefined();
  });
});

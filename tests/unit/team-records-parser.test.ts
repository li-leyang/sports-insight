import { describe, expect, it } from "vitest";
import { CURRENT_TEAMS, parseHolder, recordsOf } from "../../scripts/lib/team-records.mjs";
import teamRecords from "../../data/team-records.json";

const names = [...CURRENT_TEAMS, "Minneapolis Lakers", "Charlotte Bobcats", "Philadelphia Warriors"];
const parse = (line: string, aliases?: Record<string, string>) => parseHolder(line, names, aliases);

describe("Wikipedia team record lines", () => {
  it("reads records and their holder lines, keeping the first record of a repeated title", () => {
    const page = `==Team game records==
* '''[[Point (basketball)|Most points]] by a team in a game'''
:* 173 by the Boston Celtics
:* 173 by the Phoenix Suns
* '''Most points by a team in a game'''
:* 1 by the Utah Jazz
Some prose.
* '''Best record, season'''
:* 73–9 (.890) by the [[Golden State Warriors]], {{nbay|2015}}`;
    expect([...recordsOf(page)]).toEqual([
      ["Most points by a team in a game", ["173 by the Boston Celtics", "173 by the Phoenix Suns"]],
      ["Best record, season", ["73–9 (.890) by the [[Golden State Warriors]], {{nbay|2015}}"]],
    ]);
  });

  it("reads a season record with its winning percentage", () => {
    expect(parse("73–9 (.890) by the [[Golden State Warriors]], {{nbay|2015}}<ref>x</ref>")).toEqual({
      value: "73–9",
      pct: ".890",
      teams: ["Golden State Warriors"],
      season: 2016,
    });
  });

  it("reads a game with teams, score, date and the quarter", () => {
    expect(
      parse(
        "36 – The [[Los Angeles Lakers accomplishments and records|Los Angeles Lakers]] outscored the [[Sacramento Kings]] 40–4 in the 1st quarter on February 4, {{nbay|1986|end}}",
      ),
    ).toEqual({
      value: "36",
      teams: ["Los Angeles Lakers", "Sacramento Kings"],
      score: [40, 4],
      date: "1987-02-04",
      quarter: 1,
    });
  });

  it("takes scores in parentheses, overtimes, and historical names from link labels", () => {
    expect(
      parse(
        "370 – Detroit Pistons (186) at the [[Denver Nuggets accomplishments and records|Denver Nuggets]] (184) in 3 overtimes on December 13, {{nbay|1983|start}}",
      ),
    ).toMatchObject({ value: "370", score: [186, 184], date: "1983-12-13", overtimes: 3 });
    expect(
      parse(
        "173 by the [[Boston Celtics]] vs. the [[Los Angeles Lakers accomplishments and records|Minneapolis Lakers]] on February 27, {{nbay|1958|end}}",
      ),
    ).toMatchObject({ teams: ["Boston Celtics", "Minneapolis Lakers"], date: "1959-02-27" });
  });

  it("keeps only the first sentence, and doesn't stop at 'vs.'", () => {
    const comeback = parse(
      "'''36 points (:20 left in 2nd)''' – The Utah Jazz overcame a 36-point deficit to defeat the [[Denver Nuggets]] at home on November 27, {{nbay|1996|start}}. Utah trailed 70–34 with 20 seconds left in the 1st half.",
    );
    expect(comeback).toEqual({ value: "36", teams: ["Utah Jazz", "Denver Nuggets"], date: "1996-11-27" });
    expect(
      parse("40 by Philadelphia vs. Syracuse on November 9, 1961", {
        Philadelphia: "Philadelphia Warriors",
        Syracuse: "Syracuse Nationals",
      }),
    ).toEqual({ value: "40", teams: ["Philadelphia Warriors", "Syracuse Nationals"], date: "1961-11-09" });
  });

  it("reads date ranges, season ranges, US dates and runs", () => {
    expect(parse("33 by the Los Angeles Lakers from November 5, 1971 – January 7, 1972")).toMatchObject({
      date: "1971-11-05",
      dateTo: "1972-01-07",
    });
    expect(
      parse(
        "54 by the [[Golden State Warriors]], [[2014–15 NBA season|2014-15]] to [[2015–16 NBA season|2015-16]] season",
      ),
    ).toMatchObject({ season: 2015, seasonTo: 2016 });
    expect(parse("2 by Dallas Mavericks in 3rd quarter (4/6/1997)")).toMatchObject({ date: "1997-04-06", quarter: 3 });
    expect(parse("31-0 run by the Toronto Raptors vs. the Orlando Magic on March 29, 2026")).toMatchObject({
      value: "31–0",
    });
  });

  it("returns undefined when no team is named", () => {
    expect(parse("65 by Cincinnati on January 12, 1962")).toBeUndefined();
  });
});

describe("data/team-records.json", () => {
  const all = teamRecords.records.groups.flatMap((g) => g.records);

  it("has every chosen record with at least one holder and a Chinese title", () => {
    expect(all.length).toBeGreaterThan(40);
    for (const r of all) {
      expect(r.holders.length, r.en).toBeGreaterThan(0);
      expect(r.zh, r.en).toMatch(/\p{Script=Han}/u);
    }
  });

  it("knows the famous ones", () => {
    const record = (en: string) => all.find((r) => r.en === en)?.holders[0];
    expect(record("Best record, season")).toMatchObject({ value: "73–9", teams: ["Golden State Warriors"] });
    expect(record("Longest winning streak")).toMatchObject({ value: "33", teams: ["Los Angeles Lakers"] });
  });
});

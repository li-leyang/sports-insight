import { describe, expect, it } from "vitest";
import { parseInfobox, plain } from "../../scripts/lib/infobox.mjs";

const bird = `Intro {{Use mdy dates}}
{{Infobox basketball biography
| name = Larry Bird
| birth_date = {{birth date and age|mf=yes|1956|12|7}}
| draft_year = 1978
| draft_round = 1
| draft_pick = 6
| draft_team = [[Boston Celtics]]
| career_start = 1979
| career_end = 1992
| career_position = [[Small forward]] / [[power forward]]
| career_number = 33
| years1 = {{nbay|1979|start}}–{{nbay|1991|end}}
| team1 = [[Boston Celtics]]
| coach_team1 = [[Indiana Pacers]]
| highlights =
* 3× [[NBA champion]] ({{nbafy|1981}}, {{nbafy|1984}})
| stats_league = NBA
| stat_label1 = [[Point (basketball)|Points]]
| stat_value1 = 21,791 (24.3 ppg)
| stat_label2 = [[Rebound (basketball)|Rebounds]]
| stat_value2 = 8,974 (10.0 rpg)
| stat_label3 = [[Assist (basketball)|Assists]]
| stat_value3 = 5,695 (6.3 apg)<ref>{{cite web|url=x}}</ref>
}}
'''Larry Joe Bird''' is...`;

describe("former players' infoboxes", () => {
  it("reads the draft, career years, position and teams", () => {
    expect(parseInfobox(bird)).toMatchObject({
      draft: { year: 1978, round: 1, pick: 6, team: "Boston Celtics" },
      from: 1979,
      to: 1992,
      position: "Small forward / power forward",
      number: "33",
      teams: ["Boston Celtics"],
    });
  });

  it("reads career totals and per-game averages, ignoring references", () => {
    expect(parseInfobox(bird)?.stats).toEqual({
      pts: { total: 21791, perGame: 24.3 },
      reb: { total: 8974, perGame: 10 },
      ast: { total: 5695, perGame: 6.3 },
    });
  });

  it("lists each team once, in order", () => {
    const box = `{{Infobox basketball biography\n| team1 = [[Chicago Bulls]]\n| team2 = [[Washington Wizards]]\n| team3 = [[Chicago Bulls]]\n}}`;
    expect(parseInfobox(box)?.teams).toEqual(["Chicago Bulls", "Washington Wizards"]);
  });

  it("has no draft for undrafted players and nothing without an infobox", () => {
    expect(
      parseInfobox(`{{Infobox basketball biography\n| draft_year = 1999\n| draft_pick = Undrafted\n}}`)?.draft,
    ).toBe(undefined);
    expect(parseInfobox("No infobox here")).toBe(undefined);
  });

  it("turns wikitext into plain text", () => {
    expect(plain("[[Boston Celtics|Celtics]]<br />'''(1979)'''{{efn|x}}")).toBe("Celtics (1979)");
  });
});

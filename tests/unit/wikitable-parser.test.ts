import { describe, expect, it } from "vitest";
import { dateCell, numberCell, parseTable, playerCell, tablesOf } from "../../scripts/lib/wikitable.mjs";

const page = `Intro
{| class="wikitable"
|style="background:#CFECEC"|^
|Active NBA player
|}
{| class="wikitable sortable"
|+
|-
!Rank
!Player
!Total [[point (basketball)|points]]
!Games <br> played
|-
|1
| bgcolor="#CFECEC"|{{sortname|LeBron|James}}^
|43,850
|1,645
|-
|rowspan=2|2
|bgcolor="#FFFF99"|{{sortname|Kareem|Abdul-Jabbar|}}*
|38,387
|1,560
|-
|{{sortname|Larry|Johnson|dab=basketball, born 1969}} || 38,387 || 1,000
|}`;

describe("Wikipedia record tables", () => {
  const tables = tablesOf(page);

  it("finds every table and reads the headers as plain text", () => {
    expect(tables).toHaveLength(2);
    expect(parseTable(tables[1]).headers).toEqual(["Rank", "Player", "Total points", "Games played"]);
  });

  it("repeats a tied rank into the rows it spans and reads inline cells", () => {
    const { rows } = parseTable(tables[1]);
    expect(rows.map((r) => r.map((c) => c.content))).toEqual([
      ["1", "{{sortname|LeBron|James}}^", "43,850", "1,645"],
      ["2", "{{sortname|Kareem|Abdul-Jabbar|}}*", "38,387", "1,560"],
      ["2", "{{sortname|Larry|Johnson|dab=basketball, born 1969}}", "38,387", "1,000"],
    ]);
  });

  it("reads players with their article, active and Hall of Fame markers", () => {
    const [lebron, kareem, larry] = parseTable(tables[1]).rows.map((r) => playerCell(r[1]));
    expect(lebron).toEqual({ name: "LeBron James", title: "LeBron James", active: true, hallOfFame: false });
    expect(kareem).toMatchObject({ name: "Kareem Abdul-Jabbar", active: false, hallOfFame: true });
    expect(larry?.title).toBe("Larry Johnson (basketball, born 1969)");
    expect(playerCell({ content: "[[Karl Malone]]" })).toMatchObject({ name: "Karl Malone", title: "Karl Malone" });
  });

  it("reads numbers and dates", () => {
    expect(numberCell({ content: "[[Wilt Chamberlain's 100-point game|100]]" })).toBe(100);
    expect(numberCell({ content: "43,850" })).toBe(43850);
    expect(numberCell({ content: "—" })).toBe(undefined);
    expect(dateCell({ content: "{{dts|1962|03|02}}" })).toBe("1962-03-02");
    expect(dateCell({ content: "March 10, 2026" })).toBe("2026-03-10");
  });
});

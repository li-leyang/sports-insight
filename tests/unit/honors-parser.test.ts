import { describe, expect, it } from "vitest";
import { parseHonors, seasonsIn } from "../../scripts/lib/honors.mjs";

const article = (lines: string[]) =>
  `{{Infobox basketball biography\n| name = X\n| highlights =\n${lines.join("\n")}\n| bbr = x\n}}`;

describe("Wikipedia honors parser", () => {
  it("reads season templates, links, bare years and ranges as season end years", () => {
    expect(seasonsIn("* 4× [[NBA Most Valuable Player]] ({{nbay|2008|end}}, {{nbay|2011|end}})")).toEqual([2009, 2012]);
    expect(seasonsIn("* 22× [[NBA All-Star]] ({{nasg|2005}}–{{nasg|2008}})")).toEqual([2005, 2006, 2007, 2008]);
    expect(seasonsIn("* [[NBA champion]] ([[2012 NBA Finals|2012]], 2016)")).toEqual([2012, 2016]);
  });

  it("keeps NBA honors and skips college, other leagues and All-Star side events", () => {
    const honors = parseHonors(
      article([
        "* 2× [[NBA conference finals MVP awards|NBA Western Conference finals MVP]] ([[2022 NBA playoffs|2022]])",
        "* [[NBA Finals Most Valuable Player|NBA Finals MVP]] ([[2022 NBA Finals|2022]])",
        "* 2× [[Three-Point Contest|NBA Three-Point Contest]] champion ({{nasg|2015}}, {{nasg|2021}})",
        "* [[NBA 75th Anniversary Team]]",
        "* [[List of NBA Cup champions|NBA Cup champion]] ([[2023 NBA In-Season Tournament championship game|2023]])",
        "* SEC All-Defensive Team (2019)",
        "* ACC Rookie of the Year (2018)",
        "* [[NBA G League Rookie of the Year Award|NBA G League Rookie of the Year]] (2021)",
        "* [[NBA Rising Stars Challenge MVP|Rising Stars Challenge MVP]] ([[2017 NBA All-Star Game|2017]])",
      ]),
    );
    expect(honors).toEqual({
      wcfMvp: [2022],
      finalsMvp: [2022],
      threePoint: [2015, 2021],
      nba75: [2022],
      // The December 2023 final belongs to the 2023-24 season.
      cupChampion: [2024],
    });
  });
});

describe("player honors", () => {
  it("lists honors most important first, merging ESPN's newer awards", async () => {
    const { playerHonors } = await import("@/features/players/honors");
    // LeBron James, with an ESPN award newer than the Wikipedia sync.
    const honors = playerHonors("1966", [
      { name: "MVP", seasons: [2009, 2010, 2012, 2013] },
      { name: "All-NBA 1st Team", seasons: [2030] },
      { name: "Some New Award", seasons: [2027] },
    ]);
    expect(honors.slice(0, 3).map((h) => h.key)).toEqual(["mvp", "finalsMvp", "champion"]);
    expect(honors.find((h) => h.key === "allNba1")?.years.at(-1)).toBe(2030);
    expect(honors.find((h) => h.key === "allStar")?.years).toHaveLength(22);
    // The NBA Cup final is in December: the 2023-24 title shows as 2023.
    expect(honors.find((h) => h.key === "cupMvp")?.years).toEqual([2023]);
    expect(honors.at(-1)).toEqual({ name: "Some New Award", years: [2027] });
  });

  it("shortens runs of three or more years", async () => {
    const { formatYears } = await import("@/features/players/honors");
    expect(formatYears([2006, 2008, 2009, 2010, 2011, 2020, 2021])).toBe("2006, 2008-2011, 2020, 2021");
  });
});

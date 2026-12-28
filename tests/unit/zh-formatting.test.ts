import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { joinSentences } from "@/i18n/format";
import { arenaName, cityName, draftText, venueLine } from "@/i18n/names";
import { parseDraft } from "@/lib/espn/mappers";
import { rawScheduleResponse, rawScoreboardResponse } from "@/lib/espn/schemas";
import { formatHeight, formatMoney, formatWeight } from "@/lib/format";

const fixture = (name: string): unknown => JSON.parse(readFileSync(join(__dirname, "../fixtures/espn", name), "utf8"));

describe("money", () => {
  it("uses 万 below 100 million and 亿 from there up", () => {
    expect(formatMoney(49_500_000, "zh")).toBe("4,950万美元");
    expect(formatMoney(220_080_000, "zh")).toBe("2.2亿美元");
    expect(formatMoney(178_030_000, "zh")).toBe("1.78亿美元");
    expect(formatMoney(100_000_000, "zh")).toBe("1亿美元");
    expect(formatMoney(49_500_000, "en")).toBe("$49.5M");
  });
});

describe("height and weight", () => {
  it("are metric in Chinese and as ESPN writes them in English", () => {
    expect(formatHeight(`6' 2"`, "zh")).toBe("1.88 m");
    expect(formatHeight(`7' 0"`, "zh")).toBe("2.13 m");
    expect(formatWeight("185 lbs", "zh")).toBe("84 kg");
    expect(formatHeight(`6' 2"`, "en")).toBe(`6' 2"`);
    expect(formatWeight("185 lbs", "en")).toBe("185 lbs");
    expect(formatHeight("unknown", "zh")).toBe("unknown");
  });
});

describe("draft", () => {
  it("reads ESPN's draft line, and its absence as undrafted", () => {
    expect(parseDraft("2009: Rd 1, Pk 7 (GS)")).toEqual({ kind: "pick", year: 2009, round: 1, pick: 7, team: "GS" });
    expect(parseDraft(undefined)).toEqual({ kind: "undrafted" });
    expect(parseDraft("Something else")).toEqual({ kind: "other", text: "Something else" });
  });

  it("says who drafted the player, under the franchise's name at the time", () => {
    const zh = (line: string) => draftText(parseDraft(line), "zh");
    expect(zh("2009: Rd 1, Pk 7 (GS)")).toBe("2009年第1轮第7顺位被勇士选中");
    expect(zh("2007: Rd 1, Pk 2 (SEA)")).toBe("2007年第1轮第2顺位被超音速选中");
    expect(zh("2012: Rd 1, Pk 2 (CHA)")).toBe("2012年第1轮第2顺位被山猫选中");
    expect(zh("2016: Rd 1, Pk 22 (CHA)")).toBe("2016年第1轮第22顺位被黄蜂选中");
    expect(zh("2012: Rd 1, Pk 1 (NO)")).toBe("2012年第1轮第1顺位被黄蜂选中");
    expect(zh("2019: Rd 1, Pk 1 (NO)")).toBe("2019年第1轮第1顺位被鹈鹕选中");
    expect(draftText(parseDraft("2009: Rd 1, Pk 7 (GS)"), "en")).toBe("2009 · Round 1, Pick 7 · Warriors");
    // Kobe Bryant went to the first Charlotte Hornets, years before the Bobcats.
    expect(draftText(parseDraft("1996: Rd 1, Pk 13 (CHA)"), "en")).toBe("1996 · Round 1, Pick 13 · Hornets");
    // Former players' drafts come from Wikipedia with the team's full name at the time.
    const bird = { kind: "pick", year: 1978, round: 1, pick: 6, team: "Boston Celtics" } as const;
    expect(draftText(bird, "zh")).toBe("1978年第1轮第6顺位被波士顿凯尔特人选中");
    expect(draftText({ ...bird, team: "Seattle SuperSonics" }, "zh")).toBe("1978年第1轮第6顺位被西雅图超音速选中");
    expect(draftText({ kind: "undrafted" }, "zh")).toBe("落选秀");
    expect(draftText({ kind: "undrafted" }, "en")).toBe("Undrafted");
  });
});

describe("arenas and cities", () => {
  it("translates every arena and city in the saved schedules and scoreboard", () => {
    const games = [
      ...rawScheduleResponse.parse(fixture("schedule-13.json")).events,
      ...rawScheduleResponse.parse(fixture("schedule-24.json")).events,
      ...rawScoreboardResponse.parse(fixture("scoreboard.json")).events,
    ];
    const venues = games.flatMap((g) => g.competitions[0]?.venue ?? []);
    expect(venues.length).toBeGreaterThan(10);
    for (const v of venues) {
      if (v.fullName) expect(arenaName(v.fullName, "zh"), v.fullName).toMatch(/[一-鿿]/);
      const city = v.address?.city;
      if (city) expect(cityName(city, "zh"), city).toMatch(/^[一-鿿]+$/);
    }
  });

  it("joins arena and city, matching ESPN's names without regard to case", () => {
    expect(venueLine({ name: "Chase Center", city: "San Francisco" }, "zh")).toBe("大通中心 · 旧金山");
    expect(arenaName("crypto.com Arena", "zh")).toBe("加密网体育馆");
    expect(venueLine({ name: "Chase Center", city: "San Francisco" }, "en")).toBe("Chase Center · San Francisco");
    expect(arenaName("Brand New Arena", "zh")).toBe("Brand New Arena");
  });
});

describe("joinSentences", () => {
  it("leaves no space after a full-width full stop, one after a Western one", () => {
    expect(joinSentences(["中位数。", "按每 36 分钟。", false, undefined])).toBe("中位数。按每 36 分钟。");
    expect(joinSentences(["The median.", "Rates per 36.", false])).toBe("The median. Rates per 36.");
    expect(joinSentences([])).toBe("");
  });
});

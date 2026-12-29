import { describe, expect, it } from "vitest";
import { scoreRows } from "@/features/today/scoreboard";
import { getMessages } from "@/i18n/messages";
import { createTranslator } from "@/i18n/translator";
import type { Game } from "@/lib/nba/types";
import { timeZoneName, utcOffset } from "@/lib/time-zone-name";

const WINTER = new Date("2026-12-29T03:30:00Z");
const SUMMER = new Date("2027-07-01T03:30:00Z");

describe("time zone names", () => {
  it("uses the US abbreviations in English, daylight saving time included", () => {
    expect(timeZoneName(WINTER, "America/Los_Angeles", "en")).toBe("PST");
    expect(timeZoneName(SUMMER, "America/Los_Angeles", "en")).toBe("PDT");
    expect(timeZoneName(WINTER, "America/New_York", "en")).toBe("EST");
    expect(timeZoneName(WINTER, "Europe/London", "en")).toBe("GMT");
  });

  it("falls back to the offset from UTC where English has no common abbreviation", () => {
    expect(timeZoneName(WINTER, "Asia/Shanghai", "en")).toBe("UTC+8");
    expect(timeZoneName(WINTER, "Asia/Kolkata", "en")).toBe("UTC+5:30");
    expect(timeZoneName(SUMMER, "Europe/London", "en")).toBe("UTC+1");
  });

  it("uses the names the Chinese press uses, else Intl's", () => {
    expect(timeZoneName(WINTER, "Asia/Shanghai", "zh")).toBe("北京时间");
    expect(timeZoneName(WINTER, "America/New_York", "zh")).toBe("美东时间");
    expect(timeZoneName(SUMMER, "America/Los_Angeles", "zh")).toBe("美西时间");
    expect(timeZoneName(WINTER, "Asia/Hong_Kong", "zh")).toBe("香港时间");
    expect(timeZoneName(WINTER, "Asia/Tokyo", "zh")).toBe("日本时间");
    expect(timeZoneName(WINTER, "UTC", "zh")).toBe("UTC");
  });

  it("writes the offset as UTC±h[:mm]", () => {
    expect(utcOffset(WINTER, "Asia/Shanghai")).toBe("UTC+8");
    expect(utcOffset(WINTER, "America/Los_Angeles")).toBe("UTC-8");
    expect(utcOffset(WINTER, "UTC")).toBe("UTC");
  });
});

describe("Today's scoreboard", () => {
  const side = (id: string) => ({ team: { id, abbreviation: id, name: id, shortName: id, logo: "" }, score: 0 });
  const game = (state: Game["state"]): Game => ({
    id: state,
    date: WINTER.toISOString(),
    name: "",
    state,
    statusDetail: "",
    period: state === "in" ? 2 : undefined,
    clock: state === "in" ? "5:00" : undefined,
    home: side("13"),
    away: side("9"),
    broadcasts: [],
    neutralSite: false,
  });
  const rows = (timeZone: string, locale: "en" | "zh") =>
    scoreRows([game("pre"), game("in"), game("post")], timeZone, locale, createTranslator(getMessages(locale)));

  it("shows tip-off in the reader's time zone, named", () => {
    const [shanghai] = rows("Asia/Shanghai", "zh");
    expect(shanghai).toMatchObject({ status: "11:30", zone: { name: "北京时间", offset: "UTC+8" } });
    const [la] = rows("America/Los_Angeles", "en");
    expect(la).toMatchObject({ status: "7:30 PM", zone: { name: "PST", offset: "UTC-8" } });
  });

  it("names no zone once a game is on or over", () => {
    const [, live, over] = rows("Asia/Shanghai", "zh");
    expect(live.zone).toBeUndefined();
    expect(over.zone).toBeUndefined();
  });
});

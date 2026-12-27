import { describe, expect, it } from "vitest";
import { holidaysBetween } from "@/features/calendar/holidays";

const dayOf = (region: "us" | "cn", year: number, id: string) =>
  holidaysBetween(`${year}-01-01`, `${year}-12-31`, [region]).find((h) => h.id === `${region}-${id}-${year}`)?.day;

describe("US holidays", () => {
  it("follows the weekday rules", () => {
    expect(dayOf("us", 2026, "mlk")).toBe("2026-01-19");
    expect(dayOf("us", 2026, "presidents")).toBe("2026-02-16");
    expect(dayOf("us", 2026, "memorial")).toBe("2026-05-25");
    expect(dayOf("us", 2026, "labor")).toBe("2026-09-07");
    expect(dayOf("us", 2026, "thanksgiving")).toBe("2026-11-26");
    expect(dayOf("us", 2027, "memorial")).toBe("2027-05-31");
    expect(dayOf("us", 2027, "thanksgiving")).toBe("2027-11-25");
    expect(dayOf("us", 2027, "independence")).toBe("2027-07-04");
  });
});

describe("Chinese holidays", () => {
  it("finds the lunar festivals", () => {
    expect(dayOf("cn", 2026, "spring-festival")).toBe("2026-02-17");
    expect(dayOf("cn", 2026, "new-year-eve")).toBe("2026-02-16");
    expect(dayOf("cn", 2026, "lantern")).toBe("2026-03-03");
    expect(dayOf("cn", 2026, "dragon-boat")).toBe("2026-06-19");
    expect(dayOf("cn", 2026, "mid-autumn")).toBe("2026-09-25");
    expect(dayOf("cn", 2027, "spring-festival")).toBe("2027-02-06");
    expect(dayOf("cn", 2027, "new-year-eve")).toBe("2027-02-05");
    expect(dayOf("cn", 2027, "dragon-boat")).toBe("2027-06-09");
    expect(dayOf("cn", 2027, "mid-autumn")).toBe("2027-09-15");
  });

  it("matches the published Spring Festival dates, including years where Intl is a day off", () => {
    // Wikipedia, "Chinese New Year": 2025 to 2037.
    const published = [
      "2025-01-29",
      "2026-02-17",
      "2027-02-06",
      "2028-01-26",
      "2029-02-13",
      "2030-02-03",
      "2031-01-23",
      "2032-02-11",
      "2033-01-31",
      "2034-02-19",
      "2035-02-08",
      "2036-01-28",
      "2037-02-15",
    ];
    for (const day of published) expect(dayOf("cn", Number(day.slice(0, 4)), "spring-festival")).toBe(day);
  });

  it("gets Mid-Autumn and the Dragon Boat Festival right in later years", () => {
    expect(dayOf("cn", 2028, "mid-autumn")).toBe("2028-10-03");
    expect(dayOf("cn", 2029, "mid-autumn")).toBe("2029-09-22");
    expect(dayOf("cn", 2030, "mid-autumn")).toBe("2030-09-12");
    expect(dayOf("cn", 2028, "dragon-boat")).toBe("2028-05-28");
    expect(dayOf("cn", 2029, "dragon-boat")).toBe("2029-06-16");
    expect(dayOf("cn", 2030, "dragon-boat")).toBe("2030-06-05");
  });

  it("puts Qingming on April 4 or 5 and the fixed days where they belong", () => {
    expect(dayOf("cn", 2026, "qingming")).toBe("2026-04-05");
    expect(dayOf("cn", 2027, "qingming")).toBe("2027-04-05");
    expect(dayOf("cn", 2028, "qingming")).toBe("2028-04-04");
    expect(dayOf("cn", 2027, "national")).toBe("2027-10-01");
  });
});

describe("holidaysBetween", () => {
  it("keeps the range, the chosen countries and date order, across years", () => {
    const list = holidaysBetween("2026-12-20", "2027-02-10", ["us", "cn"]);
    expect(list.map((h) => h.id)).toEqual([
      "us-christmas-2026",
      "us-new-year-2027",
      "cn-new-year-2027",
      "us-mlk-2027",
      "cn-new-year-eve-2027",
      "cn-spring-festival-2027",
    ]);
    expect(holidaysBetween("2026-12-20", "2027-02-10", [])).toEqual([]);
    expect(holidaysBetween("2027-02-01", "2027-02-28", ["us"]).map((h) => h.zh)).toEqual(["总统日"]);
  });
});

import { describe, expect, it } from "vitest";
import { temperatureUnitFor, type Profile } from "@/features/profile/api";
import { formatBeijingTime } from "@/lib/format";

// 7:30 PM in Los Angeles on Dec 29 is 11:30 AM the next day in Beijing.
const tipOff = "2026-12-30T03:30:00Z";

describe("Beijing time", () => {
  it("reads in Chinese, with the next-day date", () => {
    expect(formatBeijingTime(tipOff, "zh")).toBe("北京时间 12月30日周三 11:30");
    expect(formatBeijingTime(tipOff, "zh", true)).toBe("北京 12/30 11:30");
  });

  it("reads in English, short enough for a calendar cell", () => {
    expect(formatBeijingTime(tipOff, "en")).toBe("Beijing Wed, Dec 30, 11:30 AM");
    expect(formatBeijingTime(tipOff, "en", true)).toBe("BJ 12/30 11:30 AM");
  });

  it("uses a 24-hour clock in Chinese", () => {
    expect(formatBeijingTime("2026-12-28T12:05:00Z", "zh", true)).toBe("北京 12/28 20:05");
  });
});

describe("temperature unit", () => {
  const profile = (temperatureUnit: "F" | "C") => ({ temperatureUnit }) as Profile;

  it("is always Celsius in Chinese", () => {
    expect(temperatureUnitFor(profile("F"), "zh")).toBe("C");
    expect(temperatureUnitFor(profile("C"), "zh")).toBe("C");
  });

  it("follows her setting in English", () => {
    expect(temperatureUnitFor(profile("F"), "en")).toBe("F");
    expect(temperatureUnitFor(profile("C"), "en")).toBe("C");
  });
});

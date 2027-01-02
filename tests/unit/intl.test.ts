import { describe, expect, it } from "vitest";
import { dayIn } from "@/features/calendar/model";
import { dateTimeFormat, numberFormat } from "@/lib/intl";

describe("the site's Intl formatters", () => {
  it("makes one formatter per locale and options, and formats as a new one would", () => {
    const a = dateTimeFormat("en-CA", { timeZone: "America/New_York" });
    expect(dateTimeFormat("en-CA", { timeZone: "America/New_York" })).toBe(a);
    expect(dateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" })).not.toBe(a);
    expect(a.format(new Date("2027-01-02T03:00Z"))).toBe("2027-01-01");
    expect(numberFormat("en-US").format(43890)).toBe("43,890");
  });

  it("throws for a time zone that isn't one, and keeps nothing for it", () => {
    expect(() => dateTimeFormat("en-US", { timeZone: "Not/AZone" })).toThrow(RangeError);
    expect(() => dateTimeFormat("en-US", { timeZone: "Not/AZone" })).toThrow(RangeError);
  });

  it("keeps at most a few hundred, the least recently used going first", () => {
    const first = numberFormat("en-US", { maximumFractionDigits: 0 });
    for (let digits = 1; digits <= 20; digits++)
      for (const style of ["decimal", "percent"] as const)
        for (const grouping of [true, false])
          for (const sign of ["auto", "always", "never", "exceptZero", "negative"] as const)
            numberFormat("en-US", { maximumFractionDigits: digits, style, useGrouping: grouping, signDisplay: sign });
    expect(numberFormat("en-US", { maximumFractionDigits: 0 })).not.toBe(first);
  });

  it("works out a season of days well within the time and memory a new formatter each took", () => {
    // The records' season of box scores asks for about 70,000 days; a new formatter for each took 3.8 seconds and
    // 1.8 GB of native memory on a laptop (January 2027), which the garbage collector barely saw. Cached, it takes
    // about 0.3 s on a laptop and a little more on a CI runner: the time budget leaves room for a slow runner.
    const before = process.memoryUsage().rss;
    const started = performance.now();
    let last = "";
    for (let i = 0; i < 70_000; i++)
      last = dayIn(new Date(1_798_000_000_000 + i * 60_000).toISOString(), "America/New_York");
    const ms = performance.now() - started;
    expect(last).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect((process.memoryUsage().rss - before) / 2 ** 20).toBeLessThan(100);
    expect(ms).toBeLessThan(1500);
  });
});

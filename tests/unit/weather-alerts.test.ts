import { describe, expect, it } from "vitest";
import { forecastAlerts, officialReason, placeAlerts } from "@/features/weather/alerts";
import { nwsEventName } from "@/features/weather/nws-events";
import { mapForecast } from "@/lib/open-meteo/mappers";
import type { DayForecast } from "@/lib/open-meteo/types";

const day = (over: Partial<DayForecast>): DayForecast => ({
  date: "2027-01-05",
  condition: "clear",
  maxC: 10,
  minC: 2,
  ...over,
});

describe("forecast alerts", () => {
  it("finds nothing on an ordinary day", () => {
    expect(forecastAlerts([day({ code: 3, gustKmh: 30, rainMm: 5, snowCm: 0 })])).toEqual([]);
  });

  it("flags storms, ice, snow, rain, heat, cold and wind at two levels, severe first", () => {
    const kinds = (d: Partial<DayForecast>) => forecastAlerts([day(d)]).map((a) => `${a.kind}:${a.level}`);
    expect(kinds({ code: 99 })).toEqual(["hail:severe"]);
    expect(kinds({ code: 95 })).toEqual(["thunderstorm:warning"]);
    expect(kinds({ code: 67 })).toEqual(["freezingRain:severe"]);
    expect(kinds({ snowCm: 20 })).toEqual(["heavySnow:severe"]);
    expect(kinds({ snowCm: 6 })).toEqual(["heavySnow:warning"]);
    expect(kinds({ rainMm: 60 })).toEqual(["heavyRain:severe"]);
    expect(kinds({ code: 65 })).toEqual(["heavyRain:warning"]);
    expect(kinds({ maxC: 40 })).toEqual(["extremeHeat:severe"]);
    expect(kinds({ minC: -14, maxC: -5 })).toEqual(["extremeCold:warning"]);
    expect(kinds({ gustKmh: 95 })).toEqual(["highWind:severe"]);
    expect(kinds({ code: 95, gustKmh: 100 })).toEqual(["highWind:severe", "thunderstorm:warning"]);
  });

  it("reads gusts, rain plus showers and snowfall from Open-Meteo", () => {
    const f = mapForecast({
      timezone: "America/Chicago",
      daily: {
        time: ["2027-01-05"],
        weather_code: [75],
        temperature_2m_max: [-3],
        temperature_2m_min: [-9],
        wind_gusts_10m_max: [64],
        rain_sum: [1],
        showers_sum: [2],
        snowfall_sum: [18],
      },
    });
    expect(f.days[0]).toMatchObject({ code: 75, gustKmh: 64, rainMm: 3, snowCm: 18, condition: "snow" });
  });
});

describe("NWS event names", () => {
  it("translates common alerts and keeps others in English", () => {
    expect(nwsEventName("Winter Storm Warning", "zh")).toBe("冬季风暴警告");
    expect(nwsEventName("Winter Storm Warning", "en")).toBe("Winter Storm Warning");
    expect(nwsEventName("Coastal Flood Watch", "zh")).toBe("沿海洪水监视");
    expect(nwsEventName("Lakeshore Flood Watch", "zh")).toBe("Lakeshore Flood Watch");
  });
});

describe("temperature swings", () => {
  it("flags a change of 12° or more in the high or the low from the day before", () => {
    const days = [
      day({ date: "2027-01-05", maxC: 2, minC: -4 }),
      day({ date: "2027-01-06", maxC: 14, minC: 1 }),
      day({ date: "2027-01-07", maxC: 10, minC: -10 }),
      day({ date: "2027-01-09", maxC: -5, minC: -12 }),
    ];
    // A thaw of 12°, then a drop of 11° in the low (not enough); the 9th has no day before it to compare.
    const swings = forecastAlerts(days).filter((a) => a.kind === "tempSwing");
    expect(swings.map((a) => a.day)).toEqual(["2027-01-06"]);
  });
});

describe("official alerts' reasons", () => {
  it("reads why an NWS alert matters from its name", () => {
    expect(officialReason("Winter Storm Warning")).toBe("heavySnow");
    expect(officialReason("Blizzard Warning")).toBe("heavySnow");
    expect(officialReason("Ice Storm Warning")).toBe("freezingRain");
    expect(officialReason("Tornado Watch")).toBe("thunderstorm");
    expect(officialReason("Hurricane Warning")).toBe("tropical");
    expect(officialReason("Flash Flood Warning")).toBe("flood");
    expect(officialReason("Extreme Heat Warning")).toBe("extremeHeat");
    expect(officialReason("Wind Chill Warning")).toBe("extremeCold");
    expect(officialReason("Dense Fog Advisory")).toBe("fog");
    expect(officialReason("Special Weather Statement")).toBe("official");
  });
});

describe("alerts for her days", () => {
  const BOSTON = { city: "Boston", lat: 42.366, lon: -71.062, timeZone: "America/New_York" };
  const forecast = [
    day({ date: "2027-01-05", maxC: 0, minC: -6 }),
    day({ date: "2027-01-06", maxC: -2, minC: -8, snowCm: 25, code: 75 }),
    day({ date: "2027-01-07", maxC: 1, minC: -5, gustKmh: 70 }),
  ];
  const storm = {
    id: "urn:oid:1",
    event: "Winter Storm Warning",
    severity: "Severe" as const,
    // 7 PM on the 5th to 7 AM on the 6th, Eastern.
    starts: "2027-01-06T00:00:00Z",
    ends: "2027-01-06T12:00:00Z",
  };

  it("keeps the forecast's alerts on her days, and official ones in effect on any of them", () => {
    const alerts = placeAlerts([{ ...BOSTON, days: ["2027-01-07"], forecast, official: [storm] }]);
    // The storm is over by the 7th; the snow is the day before she gets there.
    expect(alerts.map((a) => `${a.days.join(",")}:${a.kind ?? a.event}:${a.level}`)).toEqual([
      "2027-01-07:highWind:warning",
    ]);
    expect(alerts[0]).toMatchObject({
      key: "weather:highWind:2027-01-07:42.4,-71.1",
      city: "Boston",
      reason: "highWind",
    });
  });

  it("puts an official alert on the days it covers, in the place's time zone, and drops the forecast it repeats", () => {
    const alerts = placeAlerts([
      { ...BOSTON, days: ["2027-01-05", "2027-01-06", "2027-01-07"], forecast, official: [storm] },
    ]);
    expect(alerts.map((a) => `${a.days.join(",")}:${a.kind ?? a.event}`)).toEqual([
      "2027-01-05,2027-01-06:Winter Storm Warning",
      "2027-01-07:highWind",
    ]);
    expect(alerts[0]).toMatchObject({ key: "weather:nws:urn:oid:1", level: "severe", reason: "heavySnow" });
  });

  it("is one alert when a trip and the games on it are in one place", () => {
    const trip = { ...BOSTON, days: ["2027-01-06"], forecast, official: [] };
    const games = { ...BOSTON, days: ["2027-01-06", "2027-01-07"], forecast, official: [] };
    const alerts = placeAlerts([trip, games]);
    expect(alerts.map((a) => `${a.days.join(",")}:${a.kind}`)).toEqual(["2027-01-06:heavySnow", "2027-01-07:highWind"]);
  });
});

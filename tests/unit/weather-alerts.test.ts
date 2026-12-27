import { describe, expect, it } from "vitest";
import { forecastAlerts } from "@/features/weather/alerts";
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

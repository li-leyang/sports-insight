import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  conditionFromCode,
  mapForecast,
  mapGeocode,
  rawForecast,
  rawGeocode,
  toFahrenheit,
} from "@/lib/open-meteo/mappers";

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "../fixtures/open-meteo", name), "utf8"));

describe("Open-Meteo mappers", () => {
  it("maps a 16-day forecast and drops incomplete days", () => {
    const forecast = mapForecast(rawForecast.parse(fixture("forecast-la.json")));
    expect(forecast.timezone).toBe("America/Los_Angeles");
    expect(forecast.current?.temperatureC).toBeTypeOf("number");
    expect(forecast.days.length).toBeGreaterThanOrEqual(14);
    expect(forecast.days.every((d) => d.maxC >= d.minC)).toBe(true);
  });

  it("maps a geocoding result", () => {
    expect(mapGeocode(rawGeocode.parse(fixture("geocode-la.json")))).toMatchObject({
      name: "Los Angeles",
      countryCode: "US",
      timezone: "America/Los_Angeles",
    });
    expect(mapGeocode({})).toBeUndefined();
  });

  it("simplifies weather codes and converts units", () => {
    expect(conditionFromCode(0)).toBe("clear");
    expect(conditionFromCode(63)).toBe("rain");
    expect(conditionFromCode(81)).toBe("rain");
    expect(conditionFromCode(73)).toBe("snow");
    expect(conditionFromCode(95)).toBe("storm");
    expect(toFahrenheit(0)).toBe(32);
    expect(toFahrenheit(22.5)).toBe(73);
  });
});

import { describe, expect, it } from "vitest";
import { driveBetween, MAX_BACK_TO_BACK_DRIVE_MINUTES, shortDrive } from "@/features/calendar/drive";
import type { GamePlace } from "@/features/calendar/stays";

const place = (city: string, lat: number, lon: number, timeZone = "America/New_York"): GamePlace => ({
  city,
  lat,
  lon,
  timeZone,
});
// Arenas, as ESPN places them.
const MSG = place("New York", 40.751, -73.993);
const BARCLAYS = place("Brooklyn", 40.683, -73.975);
const PHILADELPHIA = place("Philadelphia", 39.901, -75.172);
const WASHINGTON = place("Washington", 38.898, -77.021);
const BOSTON = place("Boston", 42.366, -71.062);
const CRYPTO = place("Los Angeles", 34.043, -118.267, "America/Los_Angeles");
const INTUIT = place("Inglewood", 33.945, -118.343, "America/Los_Angeles");
const MILWAUKEE = place("Milwaukee", 43.045, -87.917, "America/Chicago");
const CHICAGO = place("Chicago", 41.881, -87.674, "America/Chicago");
const INDIANAPOLIS = place("Indianapolis", 39.764, -86.155, "America/Indiana/Indianapolis");
const HOUSTON = place("Houston", 29.751, -95.362, "America/Chicago");
const SAN_ANTONIO = place("San Antonio", 29.427, -98.437, "America/Chicago");
const DALLAS = place("Dallas", 32.79, -96.81, "America/Chicago");
const OKC = place("Oklahoma City", 35.463, -97.515, "America/Chicago");
const DENVER = place("Denver", 39.749, -105.008, "America/Denver");

describe("drive times", () => {
  it("is no drive within one city: the Knicks and the Nets, the Lakers and the Clippers", () => {
    expect(driveBetween(MSG, BARCLAYS)).toMatchObject({ minutes: 0, estimated: false });
    expect(driveBetween(CRYPTO, INTUIT)).toMatchObject({ minutes: 0, estimated: false });
  });

  it("takes the listed time either way round, from any arena in the city", () => {
    expect(driveBetween(PHILADELPHIA, MSG).minutes).toBe(110);
    expect(driveBetween(BARCLAYS, PHILADELPHIA).minutes).toBe(110);
    expect(driveBetween(WASHINGTON, PHILADELPHIA).minutes).toBe(150);
    expect(driveBetween(CHICAGO, MILWAUKEE)).toMatchObject({ minutes: 95, estimated: false });
  });

  it("lets three hours through, and not a minute more", () => {
    expect(MAX_BACK_TO_BACK_DRIVE_MINUTES).toBe(180);
    // Both listed at three hours exactly.
    expect(shortDrive(driveBetween(INDIANAPOLIS, CHICAGO))).toBe(true);
    expect(shortDrive(driveBetween(HOUSTON, SAN_ANTONIO))).toBe(true);
    // Just over: Dallas to Oklahoma City, 3 h 10; Boston to New York, 3 h 45.
    expect(shortDrive(driveBetween(DALLAS, OKC))).toBe(false);
    expect(shortDrive(driveBetween(BOSTON, MSG))).toBe(false);
    expect(shortDrive({ minutes: 181, estimated: false, km: 0 })).toBe(false);
  });

  it("estimates pairs it doesn't list on the long side", () => {
    const denverChicago = driveBetween(DENVER, CHICAGO);
    expect(denverChicago.estimated).toBe(true);
    expect(denverChicago.minutes).toBeGreaterThan(15 * 60);
    // Two made-up towns 150 km apart: about 2.6 h by the estimate, where the road would take less.
    const a = place("Here", 40, -100, "America/Chicago");
    const b = place("There", 40 + 150 / 111.2, -100, "America/Chicago");
    const near = driveBetween(a, b);
    expect(near).toMatchObject({ estimated: true });
    expect(near.minutes).toBeGreaterThanOrEqual(155);
    expect(near.minutes).toBeLessThanOrEqual(MAX_BACK_TO_BACK_DRIVE_MINUTES);
    // 200 km apart is already too far by the estimate.
    const far = place("Further", 40 + 200 / 111.2, -100, "America/Chicago");
    expect(shortDrive(driveBetween(a, far))).toBe(false);
  });
});

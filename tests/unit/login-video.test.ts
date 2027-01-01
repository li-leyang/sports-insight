import { describe, expect, it } from "vitest";
import { pickLoginVideo, type DeviceHints } from "@/features/auth/login-video";

const desktop: DeviceHints = { reducedMotion: false, portrait: false, width: 1440, height: 900, pixelRatio: 1 };
const phone: DeviceHints = { reducedMotion: false, portrait: true, width: 393, height: 852, pixelRatio: 3 };

describe("sign-in page video", () => {
  it("plays 1080p on a desktop and the upright 720p on a phone", () => {
    expect(pickLoginVideo(desktop)).toBe("court-landscape-1080");
    expect(pickLoginVideo(phone)).toBe("court-portrait-720");
  });

  it("plays 720p on small landscape screens", () => {
    expect(pickLoginVideo({ ...phone, portrait: false, width: 852, height: 393 })).toBe("court-landscape-720");
    expect(pickLoginVideo({ ...desktop, width: 1280, height: 800 })).toBe("court-landscape-720");
    expect(pickLoginVideo({ ...desktop, width: 1280, height: 800, pixelRatio: 2 })).toBe("court-landscape-1080");
  });

  it("keeps the poster with reduced motion, Save-Data or a slow connection", () => {
    expect(pickLoginVideo({ ...desktop, reducedMotion: true })).toBeNull();
    expect(pickLoginVideo({ ...phone, saveData: true })).toBeNull();
    for (const effectiveType of ["slow-2g", "2g", "3g"]) {
      expect(pickLoginVideo({ ...desktop, effectiveType })).toBeNull();
    }
    expect(pickLoginVideo({ ...desktop, effectiveType: "4g", saveData: false })).toBe("court-landscape-1080");
  });
});

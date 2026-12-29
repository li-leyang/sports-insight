import { describe, expect, it } from "vitest";
import { applicationServerKey, deviceName, pushSupport } from "@/features/push/support";

const env = {
  configured: true,
  ios: false,
  standalone: false,
  hasServiceWorker: true,
  hasPushManager: true,
  hasNotification: true,
  permission: "default" as NotificationPermission,
};

describe("pushSupport", () => {
  it("is ready in a browser that has it all", () => {
    expect(pushSupport(env)).toBe("ready");
  });

  it("asks iPhone and iPad to install first, and works in the installed app", () => {
    expect(pushSupport({ ...env, ios: true })).toBe("iosInstall");
    // Safari before 16.4 has no PushManager in Safari either; the install step comes first all the same.
    expect(pushSupport({ ...env, ios: true, hasPushManager: false })).toBe("iosInstall");
    expect(pushSupport({ ...env, ios: true, standalone: true })).toBe("ready");
    // An installed app on iOS before 16.4.
    expect(pushSupport({ ...env, ios: true, standalone: true, hasPushManager: false })).toBe("unsupported");
  });

  it("says when notifications are blocked, unsupported or not set up", () => {
    expect(pushSupport({ ...env, permission: "denied" })).toBe("denied");
    expect(pushSupport({ ...env, hasServiceWorker: false })).toBe("unsupported");
    expect(pushSupport({ ...env, configured: false })).toBe("notSetUp");
  });
});

describe("applicationServerKey", () => {
  it("decodes the URL-safe base64 key", () => {
    expect([...applicationServerKey("AQID-_8")]).toEqual([1, 2, 3, 251, 255]);
  });
});

describe("deviceName", () => {
  it.each([
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 Version/18.2 Mobile/15E148 Safari/604.1",
      5,
      "iPhone",
    ],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.2 Safari/605.1.15", 5, "iPad"],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
      0,
      "Chrome on Mac",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0",
      0,
      "Edge on Windows",
    ],
    ["Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36", 5, "Chrome on Android"],
  ])("%s", (ua, touch, name) => {
    expect(deviceName(ua, touch)).toBe(name);
  });
});

import { describe, expect, it } from "vitest";
import { runInNewContext } from "node:vm";
import {
  INSTALL_CARD_ATTRIBUTE,
  INSTALL_DISMISSED_KEY,
  INSTALL_SCRIPT,
  installMode,
  isIosBrowser,
  showInstallCard,
} from "@/features/pwa/install";

const UA = {
  iphoneSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1",
  iphoneChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  iphoneWeChat:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.54(0x18003637) NetType/WIFI Language/zh_CN",
  iphoneInstagram:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari/604.1 Instagram 360.0.0",
  ipadDesktopSite:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15",
  android:
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
};

describe("isIosBrowser", () => {
  it.each([
    ["Safari on iPhone", UA.iphoneSafari, 5, true],
    ["Chrome on iPhone", UA.iphoneChrome, 5, true],
    ["WeChat's built-in browser", UA.iphoneWeChat, 5, false],
    ["Instagram's built-in browser", UA.iphoneInstagram, 5, false],
    ["iPad asking for the desktop site", UA.ipadDesktopSite, 5, true],
    ["Safari on a Mac", UA.ipadDesktopSite, 0, false],
    ["Chrome on Android", UA.android, 5, false],
  ])("%s", (_name, ua, touchPoints, expected) => {
    expect(isIosBrowser(ua, touchPoints)).toBe(expected);
  });
});

describe("installMode", () => {
  it("offers nothing in the installed app", () => {
    expect(installMode({ standalone: true, canPrompt: true, ios: false })).toBe("none");
    expect(installMode({ standalone: true, canPrompt: false, ios: true })).toBe("none");
  });

  it("uses the browser's own install dialog when there is one", () => {
    expect(installMode({ standalone: false, canPrompt: true, ios: false })).toBe("prompt");
  });

  it("explains Add to Home Screen on iOS", () => {
    expect(installMode({ standalone: false, canPrompt: false, ios: true })).toBe("ios");
  });

  it("offers nothing where the browser can't install", () => {
    expect(installMode({ standalone: false, canPrompt: false, ios: false })).toBe("none");
  });
});

describe("showInstallCard", () => {
  it("shows until she closes it", () => {
    expect(showInstallCard("prompt", false)).toBe(true);
    expect(showInstallCard("ios", false)).toBe(true);
    expect(showInstallCard("ios", true)).toBe(false);
  });

  it("never shows where there is nothing to install", () => {
    expect(showInstallCard("none", false)).toBe(false);
  });
});

describe("INSTALL_SCRIPT", () => {
  /** Runs the head script in a stand-in page and returns the attribute it left on <html>. */
  function run({
    userAgent,
    standalone = false,
    dismissed = false,
  }: {
    userAgent: string;
    standalone?: boolean;
    dismissed?: boolean;
  }) {
    const attributes = new Map<string, string>();
    runInNewContext(INSTALL_SCRIPT, {
      addEventListener: () => {},
      matchMedia: () => ({ matches: standalone }),
      navigator: { userAgent, maxTouchPoints: 5 },
      localStorage: { getItem: (key: string) => (dismissed && key === INSTALL_DISMISSED_KEY ? "2026-12-01" : null) },
      document: { documentElement: { setAttribute: (name: string, value: string) => attributes.set(name, value) } },
    });
    return attributes.get(INSTALL_CARD_ATTRIBUTE);
  }

  it("marks Safari on an iPhone for the card, so it is there from the first paint", () => {
    expect(run({ userAgent: UA.iphoneSafari })).toBe("ios");
  });

  it("leaves the page alone when the card isn't for it", () => {
    expect(run({ userAgent: UA.iphoneSafari, standalone: true })).toBeUndefined();
    expect(run({ userAgent: UA.iphoneSafari, dismissed: true })).toBeUndefined();
    expect(run({ userAgent: UA.iphoneWeChat })).toBeUndefined();
    expect(run({ userAgent: UA.android })).toBeUndefined();
  });
});

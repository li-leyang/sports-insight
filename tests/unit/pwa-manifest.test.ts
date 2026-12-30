import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appManifest } from "@/features/pwa/manifest";
import { SPLASH_SCREENS } from "@/features/pwa/splash-screens";
import { locales } from "@/i18n/config";
import { THEME_COLOR } from "@/lib/theme";

const publicFile = (src: string) => new URL(`../../public${src}`, import.meta.url);

describe("appManifest", () => {
  it.each(locales)("is one standalone app that opens in the remembered language (%s)", (locale) => {
    const manifest = appManifest(locale);
    expect(manifest).toMatchObject({
      id: "/",
      name: "NBA Journalist Insight",
      short_name: "NBA Insight",
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: THEME_COLOR.dark,
      theme_color: THEME_COLOR.dark,
    });
  });

  it("labels the shortcuts in the page's language", () => {
    expect(appManifest("en").shortcuts?.map((s) => [s.name, s.url])).toEqual([
      ["Today", "/"],
      ["Calendar", "/calendar"],
      ["Salaries", "/salaries"],
    ]);
    expect(appManifest("zh").shortcuts?.map((s) => s.name)).toEqual(["今日速览", "日程", "薪资"]);
    expect(appManifest("zh").lang).toBe("zh-CN");
  });

  it("has regular and maskable icons at 192 and 512 px, all on disk", () => {
    const { icons = [], shortcuts = [] } = appManifest("en");
    for (const purpose of ["any", "maskable"])
      expect(icons.filter((i) => i.purpose === purpose).map((i) => i.sizes)).toEqual(["192x192", "512x512"]);
    const files = [...icons, ...shortcuts.flatMap((s) => s.icons ?? [])].map((i) => i.src);
    for (const src of files) expect(existsSync(publicFile(src)), src).toBe(true);
  });
});

describe("SPLASH_SCREENS", () => {
  it("has a drawn launch screen for every listed iPhone", () => {
    for (const screen of SPLASH_SCREENS)
      expect(existsSync(publicFile(`/splash/${screen.file}`)), screen.file).toBe(true);
    expect(new Set(SPLASH_SCREENS.map((s) => s.file)).size).toBe(SPLASH_SCREENS.length);
  });
});

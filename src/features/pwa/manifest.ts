import type { MetadataRoute } from "next";
import type { Locale } from "@/i18n/config";
import { getMessages } from "@/i18n/messages";
import { THEME_COLOR } from "@/lib/theme";

/** The manifest's address for each language; the page links the one it is in. */
export const manifestPath = (locale: Locale) => `/${locale}/manifest.webmanifest`;

/**
 * The installed app. There is one app for both languages (`id`), and it opens at "/", which the proxy sends to
 * the language she picked last, so switching language in the app sticks. The manifest is in the language of
 * the page she installs from, and the browser picks up the other one's shortcuts when she switches.
 * The shortcuts skip the language prefix for the same reason.
 */
export function appManifest(locale: Locale): MetadataRoute.Manifest {
  const { app, nav } = getMessages(locale);
  return {
    id: "/",
    name: app.name,
    short_name: app.shortName,
    description: app.tagline,
    lang: locale === "zh" ? "zh-CN" : "en",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    // Dark, like the page, for the splash screen and the status bar until the page sets its theme.
    background_color: THEME_COLOR.dark,
    theme_color: THEME_COLOR.dark,
    categories: ["sports", "news"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: nav.today, url: "/", icons: [shortcutIcon("today")] },
      { name: nav.calendar, url: "/calendar", icons: [shortcutIcon("calendar")] },
      { name: nav.salaries, url: "/salaries", icons: [shortcutIcon("salaries")] },
    ],
  };
}

function shortcutIcon(name: string) {
  return { src: `/icons/shortcut-${name}.png`, sizes: "96x96", type: "image/png" };
}

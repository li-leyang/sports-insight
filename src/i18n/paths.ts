import type { Locale } from "./config";

/** Prefixes an app path with the language, e.g. ("zh", "/trips") -> "/zh/trips". */
export function localePath(locale: Locale, path = "/"): string {
  return `/${locale}${path === "/" ? "" : path}`;
}

/** Swaps the language prefix of a pathname, keeping the rest. */
export function switchLocalePath(pathname: string, locale: Locale): string {
  const [, , ...rest] = pathname.split("/");
  return `/${locale}${rest.length ? `/${rest.join("/")}` : ""}`;
}

const AUTH_PAGES = /^\/[a-z]{2}\/(?:login|auth)(?:\/|$)/;

/**
 * Where to go after signing in. Only same-site paths are allowed (no "//evil.com" or "https://…"),
 * and never back to the sign-in pages; anything else falls back to the home page.
 */
export function safeNextPath(next: string | null | undefined, locale: Locale): string {
  const fallback = localePath(locale);
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  const url = new URL(next, "https://same.site");
  if (url.origin !== "https://same.site" || AUTH_PAGES.test(url.pathname)) return fallback;
  return url.pathname + url.search;
}

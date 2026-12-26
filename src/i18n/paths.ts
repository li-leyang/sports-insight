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

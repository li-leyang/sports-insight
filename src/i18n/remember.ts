import { LOCALE_COOKIE, type Locale } from "./config";

/** Saves the chosen language for a year so the next visit opens in it. Browser only. */
export function rememberLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

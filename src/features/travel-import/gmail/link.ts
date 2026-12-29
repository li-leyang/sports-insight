import "server-only";

import { defaultLocale, hasLocale, type Locale } from "@/i18n/config";

/** The short-lived cookie that ties Google's answer to the request that asked (OAuth `state`). */
export const OAUTH_COOKIE = "si-gmail-oauth";
export const CALLBACK_PATH = "/api/travel/gmail/callback";

/**
 * Where Google sends the person back: this site's own address (the request's origin). Each address the
 * site runs at must be listed as an authorized redirect URI on the Google OAuth client.
 */
export function callbackUrl(origin: string): string {
  return `${origin}${CALLBACK_PATH}`;
}

export function readOAuthCookie(value: string | undefined): { state: string; locale: Locale } | undefined {
  const [state, locale] = value?.split(".") ?? [];
  if (!state || state.length < 32) return undefined;
  return { state, locale: hasLocale(locale) ? locale : defaultLocale };
}

/** Trips, with the outcome of linking for the page to show. */
export function tripsUrl(origin: string, locale: Locale, gmail: "connected" | "denied" | "scope" | "failed"): URL {
  return new URL(`/${locale}/trips?gmail=${gmail}`, origin);
}

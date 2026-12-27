"use server";

import { defaultLocale, hasLocale } from "@/i18n/config";
import { getMessages } from "@/i18n/messages";
import { createTranslator } from "@/i18n/translator";
import { requireUserClient } from "@/lib/auth";
import { getAllPlayers } from "@/lib/espn/client";
import { searchFormerPlayers } from "./all-time";
import type { SearchEntry } from "./search";

/**
 * Former players (retired, or playing outside the NBA) matching a search; current players are searched in
 * the browser. Server actions can't read the route's locale, so the page passes it.
 */
export async function searchFormer(query: string, localeValue: string): Promise<SearchEntry[]> {
  await requireUserClient();
  if (typeof query !== "string" || query.trim().length < 2) return [];
  const locale = hasLocale(localeValue) ? localeValue : defaultLocale;
  const current = await getAllPlayers();
  return searchFormerPlayers(
    query.slice(0, 60),
    locale,
    createTranslator(getMessages(locale)),
    new Set(current.map((p) => p.id)),
  );
}

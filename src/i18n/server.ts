import "server-only";

import { locale as rootLocale } from "next/root-params";
import { defaultLocale, hasLocale, type Locale } from "./config";
import { getMessages } from "./messages";
import { createTranslator, type Translate } from "./translator";

/** Current locale from the `[locale]` root segment. Server Components only. */
export async function getLocale(): Promise<Locale> {
  const value = await rootLocale();
  return hasLocale(value) ? value : defaultLocale;
}

export async function getT(): Promise<Translate> {
  return createTranslator(getMessages(await getLocale()));
}

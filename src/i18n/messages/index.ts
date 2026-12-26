import type { Locale } from "../config";
import { en, type Messages } from "./en";
import { zh } from "./zh";

const dictionaries: Record<Locale, Messages> = { en, zh };

export function getMessages(locale: Locale): Messages {
  return dictionaries[locale];
}
export type { Messages };

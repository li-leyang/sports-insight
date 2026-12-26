export const locales = ["en", "zh"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";
/** Cookie that remembers the language she picked. */
export const LOCALE_COOKIE = "si-locale";

export function hasLocale(value: string | undefined): value is Locale {
  return locales.includes(value as Locale);
}

/** BCP 47 tag used for date and number formatting. */
export const intlLocale: Record<Locale, string> = { en: "en-US", zh: "zh-CN" };

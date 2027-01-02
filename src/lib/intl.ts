/**
 * The site's Intl formatters, made once per locale and options and then reused. Every `new Intl.DateTimeFormat`
 * (and `NumberFormat`, `toLocaleString` with arguments, ...) builds an ICU object in native memory behind a tiny
 * JavaScript wrapper: the garbage collector sees only the wrapper, so a loop that makes one per call grows the
 * process by gigabytes before anything is freed, and blocks the event loop while it does. The records' season
 * of box scores made about 70,000 of them per read (a day for every player's line), which took a Vercel function
 * past its 2 GB and stalled every request on it for seconds (January 2027). ESLint forbids `new Intl.*` outside
 * this module (eslint.config.mjs).
 *
 * Each kind keeps at most `MAX_PER_KIND` formatters, the least recently used going first: locales, time zones
 * and option sets are few, but a time zone can come from a reader's cookie.
 */

const MAX_PER_KIND = 200;

type Locales = string | readonly string[] | undefined;

function cached<T, O>(make: (locales: Locales, options?: O) => T) {
  const formatters = new Map<string, T>();
  return (locales?: Locales, options?: O): T => {
    const key = JSON.stringify([locales ?? null, options ?? null]);
    let formatter = formatters.get(key);
    if (formatter) {
      // Most recently used last, so the oldest is the first one out.
      formatters.delete(key);
    } else {
      // Made before it is stored: an invalid time zone or locale throws here and stores nothing.
      formatter = make(locales, options);
      if (formatters.size >= MAX_PER_KIND) formatters.delete(formatters.keys().next().value!);
    }
    formatters.set(key, formatter);
    return formatter;
  };
}

/* eslint-disable no-restricted-syntax -- the one place the formatters are made */
export const dateTimeFormat = cached<Intl.DateTimeFormat, Intl.DateTimeFormatOptions>(
  (l, o) => new Intl.DateTimeFormat(l, o),
);
export const numberFormat = cached<Intl.NumberFormat, Intl.NumberFormatOptions>((l, o) => new Intl.NumberFormat(l, o));
export const relativeTimeFormat = cached<Intl.RelativeTimeFormat, Intl.RelativeTimeFormatOptions>(
  (l, o) => new Intl.RelativeTimeFormat(l, o),
);
export const listFormat = cached<Intl.ListFormat, Intl.ListFormatOptions>((l, o) => new Intl.ListFormat(l, o));
export const pluralRules = cached<Intl.PluralRules, Intl.PluralRulesOptions>((l, o) => new Intl.PluralRules(l, o));
export const collator = cached<Intl.Collator, Intl.CollatorOptions>((l, o) => new Intl.Collator(l, o));
export const displayNames = cached<Intl.DisplayNames, Intl.DisplayNamesOptions>((l, o) => new Intl.DisplayNames(l, o!));
/* eslint-enable no-restricted-syntax */

import type { Locale } from "@/i18n/config";
import { cityName } from "@/i18n/names";
import type { Translate } from "@/i18n/translator";
import { arrivesAt, departsFrom, type TravelDay } from "../stays";
import { numberFormat } from "@/lib/intl";

/**
 * What a travel day is called: "Denver → Chicago" between two places, "Travel to Denver" from home, "Leave
 * Chicago" going home.
 */
export function travelLabel(travel: TravelDay, locale: Locale, t: Translate): string {
  const from = departsFrom(travel);
  const to = arrivesAt(travel);
  const name = (place: { city: string }) => cityName(place.city, locale);
  if (from && to) return t("calendar.travelBetween", { from: name(from), to: name(to) });
  return to ? t("calendar.travelTo", { city: name(to) }) : t("calendar.travelFrom", { city: name(from!) });
}

/** A drive's length in hours, to the half hour: "1.5", "3". */
export function driveHours(minutes: number, locale: Locale): string {
  return numberFormat(locale === "zh" ? "zh-CN" : "en-US", { maximumFractionDigits: 1 }).format(
    Math.max(0.5, Math.round(minutes / 30) / 2),
  );
}

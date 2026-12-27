import keyDatesData from "../../../data/nba-key-dates.json";

/** A league date she plans around: trade deadline, All-Star, NBA Cup, playoffs. Days are `YYYY-MM-DD`. */
export interface KeyDate {
  id: string;
  start: string;
  /** Inclusive last day of a multi-day date like All-Star Weekend. */
  end?: string;
  en: string;
  zh: string;
  /** A few words for the month grid, e.g. "Cup QF". */
  enShort: string;
  zhShort: string;
}

const bySeason = keyDatesData as unknown as Record<string, KeyDate[] | string>;

/** Curated key dates for the season ending in `endYear`, or undefined when that season isn't curated yet. */
export function curatedKeyDates(endYear: number): KeyDate[] | undefined {
  const dates = bySeason[String(endYear)];
  return Array.isArray(dates) ? dates : undefined;
}

import "server-only";

import teamRecordsData from "../../../data/team-records.json";

/** One team (or pair of teams) holding a record, read from Wikipedia into parts. */
export interface TeamRecordHolder {
  /** The record as shown: "73–9", "36", "70.7%", "+12.87". */
  value: string;
  /** Winning percentage for season records, e.g. ".890". */
  pct?: string;
  /** The record holder, then the opponent if there is one; names at the time, e.g. "Minneapolis Lakers". */
  teams: string[];
  /** Points for each team, in the order of `teams`. */
  score?: number[];
  /** `YYYY-MM-DD`; `dateTo` ends a streak. */
  date?: string;
  dateTo?: string;
  /** Season end years (2016 for 2015-16); `seasonTo` ends a streak spanning seasons. */
  season?: number;
  seasonTo?: number;
  half?: number;
  quarter?: number;
  overtimes?: number;
}

export interface TeamRecord {
  en: string;
  zh: string;
  holders: TeamRecordHolder[];
}

export type TeamRecordGroupKey =
  "season" | "streaks" | "margins" | "points" | "shooting" | "boards" | "defense" | "franchise";

export interface TeamRecordGroup {
  key: TeamRecordGroupKey;
  records: TeamRecord[];
}

const data = teamRecordsData.records as unknown as {
  updated: string;
  source: string;
  groups: TeamRecordGroup[];
};

/** The NBA's team records, grouped, as of the last `npm run sync:team-records`. */
export function teamRecords(): { updated: string; groups: TeamRecordGroup[] } {
  return { updated: data.updated, groups: data.groups };
}

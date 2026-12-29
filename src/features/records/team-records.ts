import "server-only";

import teamRecordsData from "../../../data/team-records.json";
import { dataset } from "@/lib/datasets";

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

interface TeamRecordsFile {
  updated: string;
  source: string;
  groups: TeamRecordGroup[];
}

/**
 * The NBA's team records, grouped: the freshest copy of `npm run sync:team-records` (src/lib/datasets.ts), with
 * when Wikipedia was read.
 */
export async function teamRecords(): Promise<{ groups: TeamRecordGroup[]; fetchedAt?: string; failed: boolean }> {
  const { data, fetchedAt, failed } = await dataset("team-records", teamRecordsData, (file) => {
    const records = (file as { records?: TeamRecordsFile } | null)?.records;
    return Array.isArray(records?.groups) ? records : undefined;
  });
  return { groups: data.groups, fetchedAt, failed };
}

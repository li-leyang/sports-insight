/**
 * A player's NBA honors, most important first, with the years they were won.
 * Merges `data/player-honors.json` (Wikipedia, via `npm run sync:honors`) with ESPN's live award list,
 * so honors newer than the last sync still appear.
 */
import "server-only";

import { z } from "zod";
import { type Dataset, dataset, withSchema } from "@/lib/datasets";
import honorsData from "../../../data/player-honors.json";

/** Every honor we show, in order of importance. */
export const HONOR_KEYS = [
  "mvp",
  "finalsMvp",
  "champion",
  "wcfMvp",
  "ecfMvp",
  "allNba1",
  "allNba2",
  "allNba3",
  "dpoy",
  "roy",
  "clutch",
  "mip",
  "sixthMan",
  "allRookie1",
  "allRookie2",
  "allDefensive1",
  "allDefensive2",
  "allStar",
  "allStarMvp",
  "threePoint",
  "dunk",
  "nba75",
  "cupMvp",
  "cupChampion",
  "cupAllTournament",
  "scoring",
  "rebounding",
  "assists",
  "steals",
  "blocks",
] as const;
export type HonorKey = (typeof HONOR_KEYS)[number];

/** ESPN's award names. */
const ESPN_NAMES: Record<string, HonorKey> = {
  MVP: "mvp",
  "Finals MVP": "finalsMvp",
  "NBA Western Conference Finals MVP": "wcfMvp",
  "NBA Eastern Conference Finals MVP": "ecfMvp",
  "All-NBA 1st Team": "allNba1",
  "All-NBA 2nd Team": "allNba2",
  "All-NBA 3rd Team": "allNba3",
  "Defensive Player of the Year": "dpoy",
  "Rookie of the Year": "roy",
  "Clutch Player of the Year": "clutch",
  "Most Improved Player": "mip",
  "Sixth Man of the Year": "sixthMan",
  "All-Rookie 1st Team": "allRookie1",
  "All-Rookie 2nd Team": "allRookie2",
  "All-Defensive 1st Team": "allDefensive1",
  "All-Defensive 2nd Team": "allDefensive2",
  "All-Star MVP": "allStarMvp",
  "NBA Cup MVP": "cupMvp",
  "NBA Cup All-Tournament Team": "cupAllTournament",
};

/** Honors given before New Year, so the year shown is one less than the season end year. */
const GIVEN_IN_FALL = new Set<HonorKey>(["cupMvp", "cupChampion", "cupAllTournament", "nba75"]);

const honorsSchema = z.object({
  players: z.record(z.string(), z.partialRecord(z.enum(HONOR_KEYS), z.array(z.number().int().min(1947)))),
});
type WikiHonors = z.infer<typeof honorsSchema>["players"];
const bundled: WikiHonors = honorsSchema.parse(honorsData).players;

/** Every rostered player's honors from Wikipedia, the freshest copy (src/lib/datasets.ts), with when it was read. */
export async function wikipediaHonors(): Promise<Dataset<WikiHonors>> {
  return dataset("player-honors", honorsData, (file) => withSchema(honorsSchema)(file)?.players);
}

export interface Honor {
  /** Absent for an ESPN award we don't know yet; `name` is then shown as is. */
  key?: HonorKey;
  name: string;
  /** Years the honor was given (e.g. 2013 for the 2012-13 MVP, 2023 for the December 2023 NBA Cup), oldest first. */
  years: number[];
}

/** Season end years for each honor, from both sources. */
function seasonsByHonor(playerId: string, espn: { name: string; seasons: number[] }[], wikipedia: WikiHonors) {
  const seasons = new Map<HonorKey, Set<number>>();
  const add = (key: HonorKey, list: number[]) => {
    const set = seasons.get(key) ?? new Set<number>();
    list.forEach((s) => set.add(s));
    seasons.set(key, set);
  };
  for (const [key, list] of Object.entries(wikipedia[playerId] ?? {})) add(key as HonorKey, list);
  for (const award of espn) {
    const key = ESPN_NAMES[award.name];
    if (key) add(key, award.seasons);
  }
  return seasons;
}

export function playerHonors(
  playerId: string,
  espn: { name: string; seasons: number[] }[],
  wikipedia: WikiHonors = bundled,
): Honor[] {
  const seasons = seasonsByHonor(playerId, espn, wikipedia);
  const known: Honor[] = HONOR_KEYS.flatMap((key) => {
    const set = seasons.get(key);
    if (!set?.size) return [];
    const shift = GIVEN_IN_FALL.has(key) ? 1 : 0;
    return [{ key, name: key, years: [...set].map((s) => s - shift).sort((a, b) => a - b) }];
  });
  const unknown = espn
    .filter((a) => !ESPN_NAMES[a.name] && a.seasons.length)
    .map((a) => ({ name: a.name, years: [...a.seasons].sort((x, y) => x - y) }));
  return [...known, ...unknown];
}

/** "2006, 2008-2018, 2020": runs of three or more consecutive years are shortened. */
export function formatYears(years: number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < years.length;) {
    let j = i;
    while (j + 1 < years.length && years[j + 1] === years[j] + 1) j++;
    if (j - i >= 2) parts.push(`${years[i]}-${years[j]}`);
    else for (let k = i; k <= j; k++) parts.push(String(years[k]));
    i = j + 1;
  }
  return parts.join(", ");
}

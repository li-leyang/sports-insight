/**
 * Chinese names for teams and well-known players, from curated files in `data/`.
 * Anything not listed falls back to the English name.
 */
import playersZh from "../../data/players-zh.json";
import teamsData from "../../data/teams.json";
import type { Locale } from "./config";

interface TeamExtra {
  abbreviation: string;
  zh: string;
  zhShort: string;
  lat: number;
  lon: number;
  timezone: string;
}

const teams = teamsData as Record<string, TeamExtra>;

/** Lowercase, strip accents and punctuation, so "Dončić" matches "Doncic". */
export function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ")
    .trim();
}

const playerZhByKey = new Map(
  Object.entries(playersZh as Record<string, string>).map(([en, zh]) => [normalizeName(en), zh]),
);

export function playerZhName(englishName: string): string | undefined {
  return playerZhByKey.get(normalizeName(englishName));
}

export function playerName(englishName: string, locale: Locale): string {
  return locale === "zh" ? (playerZhName(englishName) ?? englishName) : englishName;
}

export function teamExtra(teamId: string): TeamExtra | undefined {
  return teams[teamId];
}

export function teamName(
  team: { id: string; name: string; shortName?: string },
  locale: Locale,
  short = false,
): string {
  if (locale === "zh") {
    const extra = teams[team.id];
    if (extra) return short ? extra.zhShort : extra.zh;
  }
  return short ? (team.shortName ?? team.name) : team.name;
}

const divisionsZh: Record<string, string> = {
  Atlantic: "大西洋",
  Central: "中部",
  Southeast: "东南",
  Northwest: "西北",
  Pacific: "太平洋",
  Southwest: "西南",
};

/** Translates ESPN's "3rd in Pacific Division" into "太平洋赛区第3". Other text is returned as is. */
export function standingSummary(summary: string, locale: Locale): string {
  if (locale !== "zh") return summary;
  const m = /^(\d+)(?:st|nd|rd|th) in (\w+) Division$/.exec(summary);
  const division = m && divisionsZh[m[2]];
  return division ? `${division}赛区第${m[1]}` : summary;
}

const citiesZh: Record<string, string> = {
  "Abu Dhabi": "阿布扎比",
  Berlin: "柏林",
  London: "伦敦",
  Manchester: "曼彻斯特",
  "Mexico City": "墨西哥城",
  Paris: "巴黎",
};

const notesZh: Record<string, string> = {
  "NBA Cup - Group Play": "NBA杯小组赛",
  "NBA Cup - Quarterfinals": "NBA杯1/4决赛",
  "NBA Cup - Semifinals": "NBA杯半决赛",
  "NBA Cup Championship": "NBA杯决赛",
};

/** ESPN game notes such as "NBA Cup - Group Play" or "NBA Paris Game". Unknown notes stay in English. */
export function gameNote(note: string, locale: Locale): string {
  if (locale === "en") return note;
  if (notesZh[note]) return notesZh[note];
  const city = /^NBA (.+) Games?$/.exec(note)?.[1];
  return city && citiesZh[city] ? `NBA${citiesZh[city]}赛` : note;
}

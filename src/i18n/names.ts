/**
 * Chinese team names and other league vocabulary, from curated files in `data/`.
 * Player names live in `player-names.ts` (server only, so the large name file stays out of the browser).
 */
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

/** Division name, e.g. "Pacific" or "太平洋". */
export function divisionName(division: string, locale: Locale): string {
  return locale === "zh" ? (divisionsZh[division] ?? division) : division;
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

const positionsZh: Record<string, string> = {
  Guard: "后卫",
  Forward: "前锋",
  Center: "中锋",
  "Point Guard": "控球后卫",
  "Shooting Guard": "得分后卫",
  "Small Forward": "小前锋",
  "Power Forward": "大前锋",
  "Guard-Forward": "后卫/前锋",
  "Forward-Guard": "前锋/后卫",
  "Forward-Center": "前锋/中锋",
  "Center-Forward": "中锋/前锋",
};

/** ESPN position, e.g. "Guard" or "后卫". Unknown positions stay in English. */
export function positionName(position: string, locale: Locale): string {
  return locale === "zh" ? (positionsZh[position] ?? position) : position;
}

const injuryStatusZh: Record<string, string> = {
  Out: "缺阵",
  "Day-To-Day": "每日观察",
  Questionable: "出战成疑",
  Doubtful: "大概率缺阵",
  Probable: "大概率出战",
  Suspension: "禁赛",
};

/** ESPN injury status, e.g. "Out" or "缺阵". Unknown statuses stay in English. */
export function injuryStatusName(status: string, locale: Locale): string {
  return locale === "zh" ? (injuryStatusZh[status] ?? status) : status;
}

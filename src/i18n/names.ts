/**
 * Chinese team names and other league vocabulary, from curated files in `data/`.
 * Player names live in `player-names.ts` (server only, so the large name file stays out of the browser).
 */
import historicalTeamsData from "../../data/historical-teams-zh.json";
import teamsData from "../../data/teams.json";
import venuesData from "../../data/venues-zh.json";
import type { DraftInfo } from "@/lib/nba/types";
import type { Locale } from "./config";

interface TeamExtra {
  abbreviation: string;
  /** English nickname, e.g. "Warriors". */
  enShort: string;
  zh: string;
  zhShort: string;
  lat: number;
  lon: number;
  timezone: string;
}

const teams = teamsData as Record<string, TeamExtra>;
const historicalTeams: Record<string, string> = historicalTeamsData.teams;

/**
 * A franchise by its full English name at the time, e.g. "Seattle SuperSonics" or "Boston Celtics", in the
 * current language. Former names come from historical-teams-zh.json, current ones match the nickname.
 */
export function franchiseName(en: string, locale: Locale): string {
  if (locale !== "zh") return en;
  if (historicalTeams[en]) return historicalTeams[en];
  return Object.values(teams).find((t) => en.endsWith(` ${t.enShort}`))?.zh ?? en;
}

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

/**
 * The team a game was against, by its short name: "Pistons" / "活塞". By its abbreviation first, as an old game's
 * may be a former franchise's under today's id; then a former franchise by its full name ("Seattle SuperSonics",
 * 超音速); then the id. One the site doesn't know keeps ESPN's abbreviation.
 */
export function opponentName(team: { id?: string; abbreviation: string; name?: string }, locale: Locale): string {
  const extra = Object.values(teams).find((t) => t.abbreviation === team.abbreviation);
  if (extra) return locale === "zh" ? extra.zhShort : extra.enShort;
  if (team.name && historicalTeams[team.name]) return locale === "zh" ? historicalTeams[team.name] : team.name;
  const byId = team.id ? teams[team.id] : undefined;
  if (byId) return locale === "zh" ? byId.zhShort : byId.enShort;
  return team.abbreviation;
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

const lowerKeys = (names: Record<string, string>) =>
  new Map(Object.entries(names).map(([en, zh]) => [en.toLowerCase(), zh]));
const arenasZh = lowerKeys(venuesData.arenas);
const citiesZh = lowerKeys(venuesData.cities);

/** Arena name, e.g. "Chase Center" or "大通中心". Unknown arenas stay in English. */
export function arenaName(arena: string, locale: Locale): string {
  return locale === "zh" ? (arenasZh.get(arena.toLowerCase()) ?? arena) : arena;
}

/** English name of a city typed in Chinese, e.g. 旧金山 -> San Francisco; undefined when it isn't listed. */
export function cityFromChinese(zh: string): string | undefined {
  const wanted = zh.trim();
  for (const [en, name] of Object.entries(venuesData.cities)) if (name === wanted) return en;
  return undefined;
}

/** City name, e.g. "San Francisco" or "旧金山". Unknown cities stay in English. */
export function cityName(city: string, locale: Locale): string {
  return locale === "zh" ? (citiesZh.get(city.toLowerCase()) ?? city) : city;
}

/** "Chase Center · San Francisco" or "大通中心 · 旧金山". */
export function venueLine(venue: { name: string; city?: string }, locale: Locale): string {
  return [arenaName(venue.name, locale), venue.city && cityName(venue.city, locale)].filter(Boolean).join(" · ");
}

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
  const zh = city && citiesZh.get(city.toLowerCase());
  return zh ? `NBA${zh}赛` : note;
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
  "Out For Season": "赛季报销",
};

/** ESPN's injury body parts, as Chinese sports news names them. */
const injuryPartZh: Record<string, string> = {
  Abdomen: "腹部",
  Achilles: "跟腱",
  Adductor: "内收肌",
  Ankle: "脚踝",
  Arm: "手臂",
  Back: "背部",
  Calf: "小腿",
  Chest: "胸部",
  Concussion: "脑震荡",
  Elbow: "肘部",
  Eye: "眼部",
  Face: "面部",
  Finger: "手指",
  Foot: "脚部",
  Forearm: "前臂",
  Groin: "腹股沟",
  Hamstring: "腿筋",
  Hand: "手部",
  Head: "头部",
  Heel: "脚跟",
  Hip: "髋部",
  Illness: "生病",
  Jaw: "下颌",
  Knee: "膝盖",
  Leg: "腿部",
  "Lower Leg": "小腿",
  Neck: "颈部",
  Nose: "鼻部",
  Oblique: "腹斜肌",
  Pectoral: "胸肌",
  Personal: "个人原因",
  Quadriceps: "股四头肌",
  Rest: "轮休",
  Rib: "肋骨",
  Shin: "胫骨",
  Shoulder: "肩部",
  Thigh: "大腿",
  Thumb: "拇指",
  Toe: "脚趾",
  Wrist: "手腕",
};

/** ESPN's injury body part, e.g. "Knee" or "膝盖". Unknown parts stay in English. */
export function injuryPartName(part: string, locale: Locale): string {
  return locale === "zh" ? (injuryPartZh[part] ?? part) : part;
}

/** ESPN injury status, e.g. "Out" or "缺阵". Unknown statuses stay in English. */
export function injuryStatusName(status: string, locale: Locale): string {
  return locale === "zh" ? (injuryStatusZh[status] ?? status) : status;
}

/**
 * The drafting team by ESPN code. Franchises that later moved or renamed drafted under their old names:
 * the Seattle SuperSonics, the New Jersey Nets, the first Charlotte Hornets (through 2002), the Charlotte
 * Bobcats (through 2013), the Vancouver Grizzlies and the
 * New Orleans Hornets (through 2012).
 */
function draftingTeam(code: string, year: number): { en: string; zh: string } {
  // Former players' drafts come from Wikipedia with the team's full name at the time.
  if (code.includes(" ")) return { en: code, zh: franchiseName(code, "zh") };
  if (code === "SEA") return { en: "SuperSonics", zh: "超音速" };
  if (code === "NJ") return { en: "Nets", zh: "篮网" };
  // Charlotte: the first Hornets (to 2002, e.g. Kobe Bryant's 1996 draft), then the Bobcats (2004-2013).
  if (code === "CHA" && year <= 2002) return { en: "Hornets", zh: "黄蜂" };
  if (code === "CHA" && year <= 2013) return { en: "Bobcats", zh: "山猫" };
  if (code === "VAN") return { en: "Grizzlies", zh: "温哥华灰熊" };
  if (code === "NO" && year <= 2012) return { en: "Hornets", zh: "黄蜂" };
  const team = Object.values(teams).find((t) => t.abbreviation === code);
  return team ? { en: team.enShort, zh: team.zhShort } : { en: code, zh: code };
}

/** "2009 · Round 1, Pick 7 · Warriors" or "2009年第1轮第7顺位被勇士选中"; "Undrafted" or "落选秀". */
export function draftText(draft: DraftInfo, locale: Locale): string {
  if (draft.kind === "undrafted") return locale === "zh" ? "落选秀" : "Undrafted";
  if (draft.kind === "other") return draft.text;
  const team = draftingTeam(draft.team, draft.year);
  return locale === "zh"
    ? `${draft.year}年第${draft.round}轮第${draft.pick}顺位被${team.zh}选中`
    : `${draft.year} · Round ${draft.round}, Pick ${draft.pick} · ${team.en}`;
}

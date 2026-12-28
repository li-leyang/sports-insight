/** The hot lists the Trending page reads, in the order Chinese and English readers see them. */

export type PlatformId = "hupu" | "douyin" | "baidu" | "toutiao" | "bilibili" | "reddit" | "x" | "google" | "bluesky";

export interface Platform {
  id: PlatformId;
  name: { en: string; zh: string };
  /** The list as people see it on the platform. */
  home: string;
  /** Brand color of the badge. */
  color: string;
  /**
   * An NBA board (Hupu's, r/nba), so every entry is about the NBA; the other lists are about everything, and only their NBA
   * entries show (and raise an alert).
   */
  nbaBoard?: boolean;
  /** What a list's heat counts. */
  heat?: "replies" | "comments" | "posts" | "searches" | "score";
}

export const PLATFORMS: Record<PlatformId, Platform> = {
  hupu: {
    id: "hupu",
    name: { en: "Hupu NBA", zh: "虎扑 NBA" },
    home: "https://bbs.hupu.com/all-nba",
    color: "#c60100",
    nbaBoard: true,
    heat: "replies",
  },
  douyin: {
    id: "douyin",
    name: { en: "Douyin", zh: "抖音热榜" },
    home: "https://www.douyin.com/hot",
    color: "#fe2c55",
    heat: "score",
  },
  baidu: {
    id: "baidu",
    name: { en: "Baidu", zh: "百度热搜" },
    home: "https://top.baidu.com/board?tab=realtime",
    color: "#2932e1",
  },
  toutiao: {
    id: "toutiao",
    name: { en: "Toutiao", zh: "今日头条热榜" },
    home: "https://www.toutiao.com/",
    color: "#f04142",
    heat: "score",
  },
  bilibili: {
    id: "bilibili",
    name: { en: "Bilibili", zh: "B站热搜" },
    home: "https://search.bilibili.com/all",
    color: "#fb7299",
    heat: "score",
  },
  reddit: {
    id: "reddit",
    name: { en: "Reddit r/nba", zh: "Reddit r/nba" },
    home: "https://www.reddit.com/r/nba/",
    color: "#ff4500",
    nbaBoard: true,
    heat: "comments",
  },
  x: {
    id: "x",
    name: { en: "X trends (US)", zh: "X 美国趋势" },
    home: "https://trends24.in/united-states/",
    color: "#e7e9ea",
    heat: "posts",
  },
  google: {
    id: "google",
    name: { en: "Google Trends (US)", zh: "Google 美国热搜" },
    home: "https://trends.google.com/trending?geo=US",
    color: "#4285f4",
    heat: "searches",
  },
  bluesky: {
    id: "bluesky",
    name: { en: "Bluesky trends", zh: "Bluesky 趋势" },
    home: "https://bsky.app/",
    color: "#1185fe",
    heat: "posts",
  },
};

const CHINESE: PlatformId[] = ["hupu", "douyin", "baidu", "toutiao", "bilibili"];
const ENGLISH: PlatformId[] = ["reddit", "x", "google", "bluesky"];

/** Chinese readers see the Chinese lists first, English readers the English ones. */
export function platformOrder(locale: "en" | "zh"): PlatformId[] {
  return locale === "zh" ? [...CHINESE, ...ENGLISH] : [...ENGLISH, ...CHINESE];
}

/**
 * The lists an alert watches: an NBA story reaching a general hot list is news. NBA boards (Hupu, r/nba) are
 * always about the NBA, so they have no alerts.
 */
export const ALERT_PLATFORMS: PlatformId[] = (Object.keys(PLATFORMS) as PlatformId[]).filter(
  (p) => !PLATFORMS[p].nbaBoard,
);

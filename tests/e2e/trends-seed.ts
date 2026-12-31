import { createClient } from "@supabase/supabase-js";

/**
 * The trends' digest as the news job stores it (src/features/brief/trend-job.ts, brief_state "trend-digest"),
 * through the local Supabase's test writer: today's real trends of 30 December 2026, shortened, ten first and two
 * behind "show more". The same value every time, so tests running side by side may each seed it.
 */

const TOKEN = process.env.E2E_BRIEF_WRITE_TOKEN ?? "local-brief-token";

const entry = (platform: string, rank: number, title: string, heat?: number) => ({
  platform,
  key: `${platform}:${title}`,
  rank,
  title,
  url: `https://example.test/${platform}/${rank}`,
  ...(heat !== undefined && { heat }),
});

const trend = (id: string, over: Record<string, unknown>) => ({
  id,
  topic: "other",
  tone: "plain",
  score: 50,
  low: false,
  top: true,
  players: [],
  teams: [],
  ...over,
});

const summary = (zh: string, en: string) => ({ zh, en, model: "gemini-3.5-flash-lite", at: new Date().toISOString() });

export const TRADE_SUMMARY = summary(
  "据报道，奇才将安东尼·戴维斯交易至勇士，换来德雷蒙德·格林等筹码。",
  "The Wizards reportedly traded Anthony Davis to the Warriors for a package including Draymond Green.",
);

const DIGEST = {
  trends: [
    trend("story:trade", {
      anchor: "story:trade",
      topic: "trade",
      tone: "news",
      score: 134.7,
      players: ["6589", "6583"],
      teams: ["9", "27"],
      entries: [
        entry("douyin", 1, "追梦结束14年勇士生涯", 11188140),
        entry("x", 2, "Draymond", 188678),
        entry("hupu", 1, "奇才将浓眉交易到勇士，得到追梦波神穆迪和2032勇士首轮签", 13152),
        entry("bilibili", 6, "追梦浓眉互换东家谁赚了", 697227),
      ],
      summary: TRADE_SUMMARY,
    }),
    trend("game:mavs", {
      anchor: "game:mavs",
      topic: "game",
      score: 83.4,
      players: ["5041939"],
      teams: ["6"],
      entries: [
        entry("x", 22, "Cooper Flagg", 25021),
        entry("hupu", 18, "弗拉格全场29投13中，得到39分11篮板10助攻", 579),
      ],
      summary: summary(
        "库珀·弗拉格砍下39分11篮板10助攻，率领独行侠115-99击败热火。",
        "Cooper Flagg had 39 points, 11 rebounds and 10 assists as the Mavericks beat the Heat 115-99.",
      ),
    }),
    trend("game:sixers", {
      anchor: "game:sixers",
      topic: "game",
      score: 77.7,
      players: ["1966"],
      teams: ["20"],
      entries: [
        entry("bilibili", 9, "詹姆斯率76人狂胜国王43分", 670227),
        entry("hupu", 9, "詹姆斯打出个人职业生涯用时最少的三双，仅22分钟30秒", 733),
      ],
      unclear: true,
    }),
    trend("t:hupu:yang", {
      topic: "game",
      tone: "news",
      score: 64,
      players: ["5217746"],
      teams: ["22"],
      entries: [
        entry("hupu", 14, "杨瀚森今日发展联盟上半场得到0分，下半场则砍下22分", 649),
        entry("hupu", 17, "开拓者官方：球队已经将杨瀚森从发展联盟召回", 590),
      ],
    }),
    ...Array.from({ length: 6 }, (_, i) =>
      trend(`t:hupu:${i}`, {
        score: 60 - i,
        // Three only on Hupu's board (with Yang Hansen's, the four it may have among the first), three on Bilibili too.
        entries: [
          entry("hupu", 20 + i, `虎扑热帖 ${i + 1}`, 500 - i),
          ...(i >= 3 ? [entry("bilibili", 20 + i, `B站热搜 ${i + 1}`, 300000 - i)] : []),
        ],
      }),
    ),
    trend("t:hupu:birthday", {
      tone: "chatter",
      score: 6.9,
      low: true,
      top: false,
      players: ["1966"],
      entries: [entry("hupu", 10, "续写传奇！太平洋时间进入12月30日，詹姆斯正式迈入42岁", 677)],
    }),
    trend("t:bilibili:movie", {
      tone: "chatter",
      score: -8.7,
      low: true,
      top: false,
      entries: [entry("bilibili", 45, "NBA球星在B站演电影", 349913)],
    }),
  ],
};

export async function seedTrends() {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  const { error } = await db.rpc("set_brief_state", {
    token: TOKEN,
    key: "trend-digest",
    value: { at: new Date().toISOString(), ...DIGEST, memo: { summaries: {}, tries: {} } },
  });
  if (error) throw new Error(`set_brief_state: ${JSON.stringify(error)}`);
}

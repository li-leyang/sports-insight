/**
 * Reads each platform's public hot list. The only module that knows their addresses and formats.
 */
import "server-only";

import { z } from "zod";
import type { PlatformId } from "./platforms";

export interface HotEntry {
  /** Place on the platform's list, from 1. */
  rank: number;
  title: string;
  url: string;
  heat?: number;
  /** Google's "1000+": the heat is a floor. */
  heatPlus?: boolean;
  /** A line under the title: Bluesky's summary, Google's top news story. */
  detail?: string;
  /** More text to match on, not shown: Google's news headlines. */
  context?: string;
}

export interface HotList {
  fetchedAt: string;
  entries: HotEntry[];
}

/** A plain name: no browser disguise, nothing about the reader. */
const USER_AGENT = "sports-insight-trending/1.0";

async function get(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "user-agent": USER_AGENT, accept: "application/json, text/html, application/xml;q=0.9" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Hot list request failed (${res.status}): ${url}`);
  return res.text();
}

async function getJson<S extends z.ZodType>(url: string, schema: S): Promise<z.infer<S>> {
  const parsed = schema.safeParse(JSON.parse(await get(url)));
  if (!parsed.success) throw new Error(`Hot list changed shape: ${url}\n${parsed.error.message}`);
  return parsed.data;
}

const list = (entries: HotEntry[]): HotList => {
  if (entries.length === 0) throw new Error("Hot list came back empty");
  return { fetchedAt: new Date().toISOString(), entries };
};

const search = (base: string, q: string) => `${base}${encodeURIComponent(q)}`;

/** HTML entities in titles: "&amp;", "&apos;", "&#39;". */
function unescape(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

const hupuData = z.object({
  pageData: z.object({
    threads: z.array(z.object({ title: z.string(), url: z.string(), replies: z.coerce.number().optional() }).loose()),
  }),
});

/** Hupu's NBA board, its most discussed threads first. The page carries its data as `window.$$data`. */
async function hupu(): Promise<HotList> {
  const html = await get("https://bbs.hupu.com/all-nba");
  const start = html.indexOf("window.$$data=");
  if (start === -1) throw new Error("Hupu page has no data");
  const end = html.indexOf("</script>", start);
  const data = hupuData.parse(
    JSON.parse(
      html
        .slice(start + "window.$$data=".length, end)
        .trim()
        .replace(/;$/, ""),
    ),
  );
  return list(
    [...data.pageData.threads]
      .sort((a, b) => (b.replies ?? 0) - (a.replies ?? 0))
      .slice(0, 20)
      .map((t, i) => ({
        rank: i + 1,
        // "[流言板]" and "[赛后]" are the board's section marks.
        title: t.title.replace(/^(\[[^\]]+\])+/, "").trim(),
        url: new URL(t.url, "https://bbs.hupu.com").toString(),
        heat: t.replies,
      })),
  );
}

async function douyin(): Promise<HotList> {
  const data = await getJson(
    "https://www.iesdouyin.com/web/api/v2/hotsearch/billboard/word/",
    z.object({ word_list: z.array(z.object({ word: z.string(), hot_value: z.number().optional() }).loose()) }),
  );
  return list(
    data.word_list.map((w, i) => ({
      rank: i + 1,
      title: w.word,
      url: search("https://www.douyin.com/search/", w.word),
      heat: w.hot_value,
    })),
  );
}

async function baidu(): Promise<HotList> {
  const data = await getJson(
    "https://top.baidu.com/api/board?platform=wise&tab=realtime",
    z.object({
      data: z.object({
        cards: z.array(
          z.object({
            content: z.array(
              z
                .object({
                  word: z.string().optional(),
                  content: z.array(z.object({ word: z.string() }).loose()).optional(),
                })
                .loose(),
            ),
          }),
        ),
      }),
    }),
  );
  // The list is either flat or wrapped in one group, depending on the day's layout.
  const words = data.data.cards[0]?.content.flatMap((c) => (c.word ? [c.word] : (c.content ?? []).map((e) => e.word)));
  return list(
    (words ?? []).map((word, i) => ({
      rank: i + 1,
      title: word,
      url: search("https://www.baidu.com/s?wd=", word),
    })),
  );
}

async function toutiao(): Promise<HotList> {
  const data = await getJson(
    "https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc",
    z.object({
      data: z.array(
        z.object({ Title: z.string(), ClusterIdStr: z.string(), HotValue: z.coerce.number().optional() }).loose(),
      ),
    }),
  );
  return list(
    data.data.map((e, i) => ({
      rank: i + 1,
      title: e.Title,
      url: `https://www.toutiao.com/trending/${e.ClusterIdStr}/`,
      heat: e.HotValue,
    })),
  );
}

async function bilibili(): Promise<HotList> {
  const data = await getJson(
    "https://api.bilibili.com/x/web-interface/wbi/search/square?limit=50",
    z.object({
      data: z.object({
        trending: z.object({
          list: z.array(
            z.object({ keyword: z.string(), show_name: z.string(), heat_score: z.number().optional() }).loose(),
          ),
        }),
      }),
    }),
  );
  return list(
    data.data.trending.list.map((e, i) => ({
      rank: i + 1,
      title: e.show_name.trim(),
      url: search("https://search.bilibili.com/all?keyword=", e.keyword.trim()),
      heat: e.heat_score,
    })),
  );
}

/** X's US trends this hour, from trends24.in (X's own trends need a paid API). */
async function x(): Promise<HotList> {
  const html = await get("https://trends24.in/united-states/");
  // The first card is the latest hour.
  const card = /class=trend-card__list[^>]*>([\s\S]*?)<\/ol>/.exec(html)?.[1] ?? "";
  const trends = [...card.matchAll(/class=trend-link>([^<]+)<\/a>(?:<span class=tweet-count data-count=(\d*))?/g)];
  return list(
    trends.map((m, i) => {
      const title = unescape(m[1]);
      return {
        rank: i + 1,
        title,
        url: search("https://x.com/search?q=", title),
        heat: m[2] ? Number(m[2]) : undefined,
      };
    }),
  );
}

/** Google's US daily search trends, each with the news stories behind it. */
async function google(): Promise<HotList> {
  const xml = await get("https://trends.google.com/trending/rss?geo=US");
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
  const tag = (item: string, name: string) =>
    [...item.matchAll(new RegExp(`<${name}>([^<]*)</${name}>`, "g"))].map((m) => unescape(m[1]));
  return list(
    items.map((item, i) => {
      const title = tag(item, "title")[0] ?? "";
      const news = tag(item, "ht:news_item_title");
      const traffic = tag(item, "ht:approx_traffic")[0];
      return {
        rank: i + 1,
        title,
        url: search("https://www.google.com/search?q=", title),
        heat: traffic ? Number(traffic.replace(/\D/g, "")) || undefined : undefined,
        heatPlus: traffic?.endsWith("+"),
        detail: news[0],
        context: news.join(" | "),
      };
    }),
  );
}

async function bluesky(): Promise<HotList> {
  const data = await getJson(
    "https://api.bsky.app/xrpc/app.bsky.unspecced.getTrends?limit=25",
    z.object({
      trends: z.array(
        z
          .object({
            displayName: z.string(),
            link: z.string(),
            postCount: z.number().optional(),
            description: z.string().optional(),
          })
          .loose(),
      ),
    }),
  );
  return list(
    data.trends.map((t, i) => ({
      rank: i + 1,
      title: t.displayName,
      url: new URL(t.link, "https://bsky.app").toString(),
      heat: t.postCount,
      detail: t.description,
    })),
  );
}

/** Reddit's own threads, pinned at the top: the game threads and daily discussions, not stories. */
const REDDIT_HOUSEKEEPING = /^(\[?(post )?game thread|daily (discussion|local)|index thread|free talk)/i;

/**
 * r/nba's hot posts. With a Reddit app's credentials (REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET), through
 * the Data API, with comment counts; without, from r/nba's public RSS feed, titles only.
 */
function reddit(): Promise<HotList> {
  return process.env.REDDIT_CLIENT_ID && process.env.REDDIT_CLIENT_SECRET ? redditApi() : redditFeed();
}

/** The public feed, in hot order. Reddit allows feed readers without an app; read it gently (see api.ts). */
async function redditFeed(): Promise<HotList> {
  // The feed's 25 posts; a `limit` makes it answer 404.
  const res = await fetch("https://www.reddit.com/r/nba/hot/.rss", {
    headers: { "user-agent": REDDIT_AGENT, accept: "application/atom+xml" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Reddit feed request failed (${res.status})`);
  return list(redditFeedEntries(await res.text()));
}

/** The stories in r/nba's Atom feed, in its order, without Reddit's own threads. */
export function redditFeedEntries(xml: string): HotEntry[] {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)]
    .map((m) => ({
      title: unescape(/<title>([^<]*)<\/title>/.exec(m[1])?.[1] ?? ""),
      url: /<link href="([^"]+)"/.exec(m[1])?.[1] ?? "",
    }))
    .filter((e) => e.title && e.url.startsWith("https://www.reddit.com/") && !REDDIT_HOUSEKEEPING.test(e.title))
    .slice(0, 20)
    .map((e, i) => ({ rank: i + 1, ...e }));
}

/**
 * The Data API with the app's own credentials (application-only OAuth: it reads public posts and acts for no
 * user). Pinned posts are left out.
 */
async function redditApi(): Promise<HotList> {
  const id = process.env.REDDIT_CLIENT_ID!;
  const secret = process.env.REDDIT_CLIENT_SECRET!;
  const tokenRes = await fetch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": REDDIT_AGENT,
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!tokenRes.ok) throw new Error(`Reddit sign-in failed (${tokenRes.status})`);
  const { access_token } = z.object({ access_token: z.string() }).parse(await tokenRes.json());
  const res = await fetch("https://oauth.reddit.com/r/nba/hot?limit=40&raw_json=1", {
    headers: { authorization: `Bearer ${access_token}`, "user-agent": REDDIT_AGENT },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Reddit request failed (${res.status})`);
  const data = z
    .object({
      data: z.object({
        children: z.array(
          z.object({
            data: z
              .object({
                title: z.string(),
                permalink: z.string(),
                num_comments: z.number(),
                stickied: z.boolean(),
                link_flair_text: z.string().nullish(),
              })
              .loose(),
          }),
        ),
      }),
    })
    .parse(await res.json());
  return list(
    data.data.children
      .map((c) => c.data)
      .filter((p) => !p.stickied && !REDDIT_HOUSEKEEPING.test(p.title))
      .slice(0, 20)
      .map((p, i) => ({
        rank: i + 1,
        title: p.title,
        url: `https://www.reddit.com${p.permalink}`,
        heat: p.num_comments,
        detail: p.link_flair_text ?? undefined,
      })),
  );
}

/** Reddit asks for a User-Agent naming the platform, app and version. */
const REDDIT_AGENT = "web:sports-insight-trending:1.0";

const readers: Record<PlatformId, () => Promise<HotList>> = {
  hupu,
  douyin,
  baidu,
  toutiao,
  bilibili,
  reddit,
  x,
  google,
  bluesky,
};

/** A platform's hot list as it is now. Not cached here: trending/api.ts caches what it finds in it. */
export function readHotList(platform: PlatformId): Promise<HotList> {
  return readers[platform]();
}

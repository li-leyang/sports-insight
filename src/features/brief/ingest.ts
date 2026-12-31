/**
 * Reads the brief's sources and stores what they say: run on a schedule (src/features/schedule, or
 * src/app/api/brief/[job]/route.ts) and
 * when someone opens Today with a stale brief (src/app/api/brief/refresh/route.ts). Never on a page load.
 *
 * - "news" (every 15 minutes): ESPN news (with the text of free stories), ESPN's injury list and its changes,
 *   ESPN's transactions, the RSS feeds; tagged with players and teams, made into ranked stories; X's NBA trends;
 *   last night's best lines from the box scores.
 * - "media" (hourly): new podcast and YouTube episodes; old rows pruned.
 *
 * A run takes a lock first, so overlapping triggers make one run. Each source is read at most once every few
 * minutes (and feeds with their ETag), whatever triggers the run. A source that fails is recorded and the others
 * go on; the run then reports the failure (and the route answers 500), so it is seen.
 */
import "server-only";

import { boxScoresFor, playerGames } from "@/features/boxscores/store";
import { allTimePlayer } from "@/features/players/all-time";
import { briefTransactions } from "@/features/transactions/api";
import { getTrending, terms as nbaTerms } from "@/features/trending/api";
import { lexicon, type Lexicon } from "@/features/trending/match";
import { type PlatformId, platformOrder } from "@/features/trending/platforms";
import { getAllPlayers, getArticle, getInjuries, getNews, getScoreboard } from "@/lib/espn/client";
import { readFeed } from "@/lib/feeds/client";
import { plainText } from "@/lib/feeds/parse";
import { dayInZone } from "@/lib/format";
import type { Game, NewsArticle } from "@/lib/nba/types";
import { topicOf, topicOfTransaction } from "./classify";
import { clusterItems } from "./cluster";
import { injuryChanges, injuryItem, injuryRow } from "./injuries";
import { bylineCredit, isNews, newsCredit } from "./insiders";
import type { Heat, MediaEpisode, NewsItem, Performance } from "./model";
import { type RankContext, storyScore } from "./rank";
import { MEDIA_SOURCES, RSS_SOURCES, sourceOf } from "./sources";
import { performancesOf, recapCareerHigh } from "./standouts";
import { deliverPushes } from "@/features/push/deliver";
import {
  briefWriter,
  claimRun,
  finishRun,
  prune,
  readBriefAsWriter,
  readIngestState,
  replaceStories,
  saveEpisodes,
  saveInjuries,
  saveItems,
  savePerformances,
  setState,
  type SourceRun,
  type Writer,
} from "./store";
import { tagItem } from "./tag";
import { writeTradeCard } from "./trade-card-job";
import { translateNews } from "./translate-job";
import { updateTrends } from "./trend-job";
import { writeDigest } from "./digest-job";

const HOUR = 3_600_000;
/** Stories are made again from the last three days of items. */
const WINDOW = 72 * HOUR;
/** No source is read more often than this, however often runs are triggered. */
export const SOURCE_GAP_MS = 4 * 60_000;
/** Free ESPN stories whose text is read per run: the rest wait for the next run. */
const ARTICLES_PER_RUN = 12;
const MEDIA_DAYS = 7;

export type Job = "news" | "media";
export const JOBS: readonly Job[] = ["news", "media"];

export interface RunResult {
  job: Job;
  /** False when another run is going, or one started moments ago. */
  ran: boolean;
  ok: boolean;
  sources: Record<string, SourceRun>;
  stories?: number;
}

/** Why a trigger may start a run: how long since the last one started it waits for. */
const MIN_GAP_SECONDS = { schedule: 60, open: 5 * 60, manual: 60 } as const;
export type Trigger = keyof typeof MIN_GAP_SECONDS;

/** Runs `job` unless one is going or started less than the trigger's gap ago. */
export async function runJob(job: Job, trigger: Trigger, now = new Date()): Promise<RunResult> {
  const w = briefWriter();
  if (!(await claimRun(w, job, MIN_GAP_SECONDS[trigger]))) return { job, ran: false, ok: true, sources: {} };
  const sources: Record<string, SourceRun> = {};
  let last: Record<string, SourceRun> = {};
  let stories: number | undefined;
  let ok = false;
  try {
    const state = await readIngestState(w, new Date(now.getTime() - WINDOW).toISOString());
    last = state.runs[job]?.detail ?? {};
    if (job === "news") stories = await news(w, state, last, sources, now, trigger);
    else await media(w, last, sources, now);
    ok = Object.values(sources).every((s) => s.ok);
  } finally {
    // Sources skipped or not reached this time keep their last read (its time and ETag).
    await finishRun(w, job, ok, { ...last, ...sources });
  }
  return { job, ran: true, ok, sources, stories };
}

/** Reads a source unless it was read moments ago; records how it went. */
export async function step<T>(
  id: string,
  last: Record<string, SourceRun>,
  sources: Record<string, SourceRun>,
  now: Date,
  read: (prev?: SourceRun) => Promise<{ value: T; count: number; etag?: string; lastModified?: string }>,
  always = false,
): Promise<T | undefined> {
  const prev = last[id];
  if (!always && prev?.ok && now.getTime() - new Date(prev.at).getTime() < SOURCE_GAP_MS) {
    sources[id] = { ...prev, skipped: true };
    return undefined;
  }
  try {
    const { value, count, etag, lastModified } = await read(prev);
    sources[id] = { at: now.toISOString(), ok: true, count, etag, lastModified };
    return value;
  } catch (error) {
    console.error(`Brief: reading ${id} failed`, error);
    sources[id] = {
      at: now.toISOString(),
      ok: false,
      error: String(error instanceof Error ? error.message : error).slice(0, 300),
    };
    return undefined;
  }
}

/** Who plays for whom today, and the matcher's names. */
async function names(): Promise<{ lex: Lexicon; teamOf: (id: string) => string | undefined }> {
  const [terms, players] = await Promise.all([nbaTerms(), getAllPlayers()]);
  const team = new Map(players.map((p) => [p.id, p.teamId]));
  return { lex: lexicon(terms), teamOf: (id) => team.get(id) };
}

function espnItem(
  a: NewsArticle,
  tag: (
    i: { title: string; summary?: string },
    espn: { players: string[]; teams: string[] },
  ) => { players: string[]; teams: string[] } | undefined,
): NewsItem | undefined {
  const kind = a.type === "Recap" ? "recap" : a.type === "Preview" ? "preview" : a.type === "Media" ? "video" : "news";
  const tags = tag({ title: a.headline, summary: a.description }, { players: a.athletes, teams: a.teams });
  if (!tags) return undefined;
  const topic = topicOf(a.headline, a.description, a.type);
  return {
    id: `espn:${a.id}`,
    source: "espn",
    kind,
    topic,
    title: a.headline,
    summary: a.description,
    url: a.url,
    publishedAt: a.published,
    byline: a.byline,
    reporter: newsCredit(topic, a.description ?? ""),
    players: tags.players,
    teams: tags.teams,
    gameId: a.gameId,
  };
}

const ZH_PLATFORMS: PlatformId[] = ["hupu", "douyin", "baidu", "toutiao", "bilibili"];
/** The lists a story's heat counts: the Chinese ones and X's (model.ts, Heat). */
const HEAT_PLATFORMS: PlatformId[] = [...ZH_PLATFORMS, "x"];

async function news(
  w: Writer,
  state: Awaited<ReturnType<typeof readIngestState>>,
  last: Record<string, SourceRun>,
  sources: Record<string, SourceRun>,
  now: Date,
  trigger: Trigger,
): Promise<number> {
  const since = now.getTime() - WINDOW;
  const { lex, teamOf } = await names();
  const tag = (
    i: { title: string; summary?: string },
    espn: { players: string[]; teams: string[] } = { players: [], teams: [] },
    strict = false,
  ) => tagItem(i, lex, espn, { strict, teamOf });
  const known = new Map(state.items.map((i) => [i.id, i]));
  const fresh: NewsItem[] = [];

  const etDay = (offset: number) => dayInZone(new Date(now.getTime() + offset * 24 * HOUR), "America/New_York");
  const boards = Promise.all(
    [-1, 0, 1].map((d) => getScoreboard(etDay(d).replaceAll("-", "")).catch(() => [] as Game[])),
  );

  await Promise.all([
    // ESPN news, and the text of free stories not read yet.
    step("espn", last, sources, now, async () => {
      const articles = await getNews(50);
      const items = articles.flatMap((a) => espnItem(a, tag) ?? []);
      const toRead = articles
        .filter((a) => !a.premium && (a.type === "HeadlineNews" || a.type === "Story") && !known.has(`espn:${a.id}`))
        .slice(0, ARTICLES_PER_RUN);
      const texts = new Map<string, string>();
      for (let i = 0; i < toRead.length; i += 4)
        await Promise.all(
          toRead.slice(i, i + 4).map(async (a) => {
            try {
              const story = await getArticle(a.id);
              if (!story.premium) texts.set(`espn:${a.id}`, story.text);
            } catch (error) {
              console.error(`Brief: ESPN story ${a.id} unreadable`, error);
            }
          }),
        );
      for (const item of items) {
        const text = texts.get(item.id);
        if (text) {
          item.body = text;
          item.reporter ??= newsCredit(item.topic, text.split("\n\n").slice(0, 3).join(" "));
        }
        // Keep an earlier run's credit when this one has no text to read it from; news only, as newsCredit.
        if (isNews(item.topic)) item.reporter ??= known.get(item.id)?.reporter;
        // Shams writes up his own scoops: his byline credits him when the text names no one.
        item.reporter ??= bylineCredit(item.byline, item.topic);
      }
      fresh.push(...items);
      return { value: undefined, count: items.length };
    }),
    // ESPN's injury list: what changed since the last read becomes an item.
    step("espn-injuries", last, sources, now, async () => {
      const rows = (await getInjuries()).map(injuryRow);
      if (rows.length === 0) throw new Error("ESPN's injury list came back empty");
      const changes = injuryChanges(state.injuries, rows, now.toISOString());
      await saveInjuries(w, rows, changes);
      fresh.push(...changes.map(injuryItem));
      return { value: undefined, count: rows.length };
    }),
    // ESPN's transactions: the record of what happened.
    step("espn-transactions", last, sources, now, async () => {
      const today = etDay(0);
      const entries = await briefTransactions(today, etDay(-3));
      const items = entries.map((e): NewsItem => {
        const playerIds = e.players.filter((p) => p);
        return {
          id: `txn:${e.key}`,
          source: "espn-transactions",
          kind: "transaction",
          topic: topicOfTransaction(e.kinds),
          title: e.notes.map((n) => n.note).join(" "),
          url: "https://www.espn.com/nba/transactions",
          // ESPN dates moves by day: take noon Eastern, about when most are announced, unless that is still ahead.
          publishedAt: new Date(Math.min(now.getTime(), new Date(`${e.date}T12:00:00-05:00`).getTime())).toISOString(),
          players: playerIds,
          teams: [...new Set([...e.teams, ...playerIds.flatMap((p) => teamOf(p) ?? [])])],
          body: JSON.stringify(e.notes),
        };
      });
      fresh.push(...items);
      return { value: undefined, count: items.length };
    }),
    // The RSS feeds, each with its ETag so an unchanged one isn't downloaded again.
    ...RSS_SOURCES.map((source) =>
      step(source.id, last, sources, now, async (prev) => {
        const read = await readFeed(source.feed, { etag: prev?.etag, lastModified: prev?.lastModified });
        if (read.unchanged) return { value: undefined, count: 0, ...read.cache };
        const items = read.feed.entries.flatMap((e): NewsItem[] => {
          if (new Date(e.published).getTime() < since || !e.url) return [];
          // Hoops Rumors' category tags name the team and the player; they help the matcher.
          const tags = tag(
            { title: e.title, summary: [e.summary, e.categories.join(". ")].filter(Boolean).join(" ") },
            undefined,
            source.nbaOnly,
          );
          if (!tags) return [];
          const topic = topicOf(e.title, e.summary);
          return [
            {
              id: `${source.id}:${e.id}`.slice(0, 300),
              source: source.id,
              kind: "news",
              topic,
              title: e.title,
              // The Athletic's dek is all that is public; never more.
              summary: e.summary?.slice(0, source.paywalled ? 400 : 1200),
              url: e.url,
              publishedAt: e.published,
              byline: e.author?.replace(/^\S+@\S+\s*\((.*)\)$/, "$1"),
              // The whole public text: "As was first reported by ESPN's Shams Charania" is often past the dek.
              reporter: source.paywalled
                ? newsCredit(topic, e.summary ?? "")
                : newsCredit(topic, [e.summary ?? "", plainText(e.html ?? "")].join(" "), e.html),
              paywalled: source.paywalled,
              players: tags.players,
              teams: tags.teams,
            },
          ];
        });
        fresh.push(...items);
        return { value: undefined, count: items.length, ...read.cache };
      }),
    ),
  ]);

  // A feed unchanged since the last read keeps its items, which are already stored.
  const byId = new Map(state.items.map((i) => [i.id, i]));
  for (const item of fresh) {
    const before = byId.get(item.id);
    // A translation says what the item said: one whose title or summary changed is translated again (as stored).
    const same = before && before.title === item.title && (before.summary ?? "") === (item.summary ?? "");
    byId.set(item.id, { ...before, ...item, body: item.body, zh: same ? before.zh : undefined });
  }
  const window = [...byId.values()].filter((i) => new Date(i.publishedAt).getTime() >= since);
  await saveItems(
    w,
    fresh.filter((i) => new Date(i.publishedAt).getTime() >= since),
  );

  // Who is talked about, from the hot lists (Trending's shared cache), X's NBA trends for the page, and every list
  // for the trends' digest (trend-job.ts).
  const trending = await step(
    "trending",
    last,
    sources,
    now,
    async () => {
      const lists = await getTrending(platformOrder("zh"));
      const x = lists.find((l) => l.platform === "x");
      await setState(w, "x-trends", {
        fetchedAt: x?.fetchedAt,
        items: (x?.items ?? [])
          .slice(0, 10)
          .map((i) => ({ title: i.title, url: i.url, rank: i.rank, players: i.players, teams: i.teams })),
      });
      return { value: lists, count: lists.reduce((n, l) => n + l.items.length, 0) };
      // Trending keeps its own shared cache (a minute or so), so it is asked every run: the ranks need it.
    },
    true,
  );
  const heatOf = new Map<string, Heat>();
  for (const list of trending ?? [])
    if (HEAT_PLATFORMS.includes(list.platform))
      for (const item of list.items)
        for (const key of [...item.players.map((p) => `p:${p}`), ...item.teams.map((t) => `t:${t}`)]) {
          const h = heatOf.get(key) ?? {};
          if (list.platform === "x") h.x = (h.x ?? 0) + 1;
          else h.zh = (h.zh ?? 0) + 1;
          heatOf.set(key, h);
        }

  const games = (await boards).flat();
  const soon = games.filter((g) => g.state !== "post" && new Date(g.date).getTime() - now.getTime() < 24 * HOUR);
  const ctx: RankContext = {
    fame: (id) => allTimePlayer(id)?.fame ?? 0,
    weight: (id) => sourceOf(id)?.weight ?? 1,
    heat: (players, teams) => {
      // The players' heat, else the teams'.
      const sum = (keys: string[]) =>
        keys.reduce<Heat>((acc, k) => {
          const h = heatOf.get(k);
          return { zh: (acc.zh ?? 0) + (h?.zh ?? 0), x: (acc.x ?? 0) + (h?.x ?? 0) };
        }, {});
      const p = sum(players.map((id) => `p:${id}`));
      return (p.zh ?? 0) + (p.x ?? 0) > 0 ? p : sum(teams.map((id) => `t:${id}`));
    },
    playingSoon: new Set(soon.flatMap((g) => [g.home.team.id, g.away.team.id])),
  };
  const stories = clusterItems(window, ctx.weight, (story, items) => storyScore(story, items, ctx));
  await replaceStories(w, new Date(since).toISOString(), stories);

  await step("standouts", last, sources, now, async () => {
    const finished = games.filter((g) => g.state === "post" && now.getTime() - new Date(g.date).getTime() < 36 * HOUR);
    const list = await standoutsOf(finished, window);
    await savePerformances(w, list);
    return { value: undefined, count: list.length };
  });

  // Notifications: every run, so the morning brief goes at her time and breaking news within minutes.
  await step(
    "push",
    last,
    sources,
    now,
    async () => {
      const r = await deliverPushes(w, now);
      return { value: r, count: r.sent };
    },
    true,
  );
  // A short take on a fresh big trade (one Gemini request a trade, when it is first seen), the headlines in
  // Chinese (a request for many, now and then) and the top stories' digest (when they change), side by side.
  // Last, as they may take a minute: the notifications don't wait for them. Scheduled runs only: a refresh on
  // open has a minute, and a card can take most of one.
  if (trigger === "schedule") {
    const rows = stories.map((s) => ({ ...s, itemRows: s.items.flatMap((id) => byId.get(id) ?? []) }));
    const stored = readBriefAsWriter(w, { stories: now.toISOString(), changes: now.toISOString() });
    await Promise.all([
      step(
        "trade-card",
        last,
        sources,
        now,
        async () => {
          const wrote = await writeTradeCard(w, rows, (await stored).tradeCards, ctx.fame, etDay(0), now);
          return { value: undefined, count: wrote ? 1 : 0 };
        },
        true,
      ),
      step(
        "translate",
        last,
        sources,
        now,
        async () => {
          const result = await translateNews(w, rows, (await stored).translateState, now);
          return { value: undefined, count: result.translated };
        },
        true,
      ),
      step(
        "trends",
        last,
        sources,
        now,
        async () => {
          // The games of the last day and a half, with their box scores (saved ones are read, not fetched).
          const ended = games.filter((g) => g.state === "post" && now.getTime() - Date.parse(g.date) < 40 * HOUR);
          const boxes = await boxScoresFor(ended.map((g) => g.id)).catch((error: unknown) => {
            console.error("Brief: reading box scores for the trends failed", error);
            return [];
          });
          const result = await updateTrends(
            w,
            { lists: trending ?? [], stories: rows, games, boxes, stored: (await stored).trendState, fame: ctx.fame },
            now,
          );
          return { value: undefined, count: result.summarized };
        },
        true,
      ),
      step(
        "digest",
        last,
        sources,
        now,
        async () => {
          const result = await writeDigest(w, rows, (await stored).digestState, now);
          return { value: undefined, count: result.bullets };
        },
        true,
      ),
    ]);
  }

  return stories.length;
}

/** Every line of the finished games, with season highs (from the saved box scores) and career highs (the recap). */
async function standoutsOf(games: Game[], items: NewsItem[]): Promise<Performance[]> {
  const boxes = await boxScoresFor(games.map((g) => g.id));
  const out: Performance[] = [];
  for (const box of boxes) {
    const recap = items.find((i) => i.gameId === box.gameId && i.kind === "recap");
    const recapText = [recap?.title, recap?.summary].filter(Boolean).join(". ");
    const first = performancesOf(box);
    // Season highs for the night's scorers only: a few reads of their own games.
    const scorers = first.filter((p) => p.line.pts >= 25);
    const best = new Map<string, { pts: number; games: number }>();
    await Promise.all(
      scorers.map(async (p) => {
        const season = await playerGames(p.playerId, box.season, box.seasonType).catch(() => []);
        const before = season.filter((g) => g.date < box.date);
        const pts = before.flatMap((g) =>
          g.teams.flatMap((t) => t.players.filter((x) => x.id === p.playerId).map((x) => x.pts)),
        );
        best.set(p.playerId, { pts: Math.max(0, ...pts), games: pts.length });
      }),
    );
    const names = new Map(box.teams.flatMap((t) => t.players.map((p) => [p.id, p.name])));
    out.push(
      ...performancesOf(box, (id) => ({
        seasonBest: best.get(id),
        careerHigh: recapText ? recapCareerHigh(recapText, names.get(id) ?? "") : false,
      })),
    );
  }
  return out;
}

async function media(
  w: Writer,
  last: Record<string, SourceRun>,
  sources: Record<string, SourceRun>,
  now: Date,
): Promise<void> {
  const since = now.getTime() - MEDIA_DAYS * 24 * HOUR;
  const { lex, teamOf } = await names();
  const episodes: MediaEpisode[] = [];
  await Promise.all(
    MEDIA_SOURCES.map((source) =>
      step(source.id, last, sources, now, async (prev) => {
        const read = await readFeed(source.feed, { etag: prev?.etag, lastModified: prev?.lastModified }, 20_000);
        if (read.unchanged) return { value: undefined, count: 0, ...read.cache };
        const found = read.feed.entries.flatMap((e): MediaEpisode[] => {
          const url = source.kind === "podcast" ? (e.audio ?? e.url) : e.url;
          if (new Date(e.published).getTime() < since || !url) return [];
          const tags = tagItem({ title: e.title, summary: e.summary }, lex, {}, { strict: source.nbaOnly, teamOf });
          if (!tags) return [];
          return [
            {
              id: `${source.id}:${e.id}`.slice(0, 300),
              source: source.id,
              kind: source.kind,
              title: e.title,
              url,
              publishedAt: e.published,
              durationSeconds: e.durationSeconds,
              players: tags.players.slice(0, 8),
              teams: tags.teams.slice(0, 6),
            },
          ];
        });
        episodes.push(...found);
        return { value: undefined, count: found.length, ...read.cache };
      }),
    ),
  );
  await saveEpisodes(w, episodes);
  await prune(w);
}

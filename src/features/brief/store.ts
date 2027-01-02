/**
 * The brief's rows in Supabase (supabase/migrations/0015_daily_brief.sql). Writes go through the token-checked
 * functions with the server's BRIEF_WRITE_TOKEN; reads are the signed-in reader's, through `brief_view`.
 */
import "server-only";

import { createClient as createPlainClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { InjuryChange, InjuryRow, MediaEpisode, NewsItem, Performance, Story } from "./model";
import { siteZhNames } from "@/i18n/site-zh-names";
import { storedTakes, type StoredTake } from "./takes/schema";
import { EMPTY_CARDS, readTradeCards, type TradeCards } from "./trade-card";

/** The token that may write the brief; without it the server can read but not ingest. */
const writeToken = () => process.env.BRIEF_WRITE_TOKEN || undefined;

function writer() {
  const env = getSupabaseEnv();
  const token = writeToken();
  if (!env || !token) return undefined;
  return { db: createPlainClient<Database>(env.url, env.key, { auth: { persistSession: false } }), token };
}

export type Writer = NonNullable<ReturnType<typeof writer>>;

export function briefWriter(): Writer {
  const w = writer();
  if (!w) throw new Error("Writing the brief needs NEXT_PUBLIC_SUPABASE_URL, its key and BRIEF_WRITE_TOKEN");
  return w;
}

/** Throws with the function's name, so a failed write fails the run loudly. */
async function call<T>(name: string, run: PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
  const { data, error } = await run;
  if (error) throw new Error(`Brief: ${name} failed: ${JSON.stringify(error)}`);
  return data as T;
}

// Stored rows, snake_case, as the database returns them.
const nullable = <T extends z.ZodType>(s: T) => s.nullish().transform((v) => v ?? undefined);
const itemRow = z.object({
  id: z.string(),
  source: z.string(),
  kind: z.enum(["news", "recap", "preview", "video", "transaction", "injury"]),
  topic: z.enum(["trade", "signing", "release", "extension", "injury", "suspension", "offcourt", "game", "other"]),
  title: z.string(),
  summary: nullable(z.string()),
  url: nullable(z.string()),
  published_at: z.string(),
  byline: nullable(z.string()),
  reporter: nullable(z.string()),
  paywalled: z.boolean().default(false),
  players: z.array(z.string()).default([]),
  teams: z.array(z.string()).default([]),
  game_id: nullable(z.string()),
  body: nullable(z.string()),
  // Migration 0022; absent before it is applied.
  title_zh: nullable(z.string()),
  summary_zh: nullable(z.string()),
  zh_model: nullable(z.string()),
});

const toItem = (r: z.infer<typeof itemRow>): NewsItem => ({
  id: r.id,
  source: r.source,
  kind: r.kind,
  topic: r.topic,
  title: r.title,
  summary: r.summary,
  url: r.url,
  publishedAt: new Date(r.published_at).toISOString(),
  byline: r.byline,
  reporter: r.reporter,
  paywalled: r.paywalled,
  players: r.players,
  teams: r.teams,
  gameId: r.game_id,
  body: r.body,
  // Translations stored before the safety net (or a name the model left in English) get the site's names here.
  zh: r.title_zh
    ? {
        title: siteZhNames(r.title_zh, r),
        summary: r.summary_zh ? siteZhNames(r.summary_zh, r) : r.summary_zh,
        model: r.zh_model ?? "",
      }
    : undefined,
});

const injuryRowSchema = z.object({
  player_id: z.string(),
  team_id: z.string(),
  name: z.string(),
  status: z.string(),
  injury: nullable(z.string()),
  detail: nullable(z.string()),
  side: nullable(z.string()),
  return_date: nullable(z.string()),
  comment: nullable(z.string()),
  reported_at: nullable(z.string()),
});

const toInjury = (r: z.infer<typeof injuryRowSchema>): InjuryRow => ({
  playerId: r.player_id,
  teamId: r.team_id,
  name: r.name,
  status: r.status,
  injury: r.injury,
  detail: r.detail,
  side: r.side,
  returnDate: r.return_date,
  comment: r.comment,
  reportedAt: r.reported_at,
});

/** What a run records per source: when it was read, and what happened. */
export const sourceRun = z.object({
  at: z.string(),
  ok: z.boolean(),
  count: z.number().optional(),
  skipped: z.boolean().optional(),
  error: z.string().optional(),
  etag: z.string().optional(),
  lastModified: z.string().optional(),
});
export type SourceRun = z.infer<typeof sourceRun>;

const runRow = z.object({
  job: z.string(),
  started_at: nullable(z.string()),
  finished_at: nullable(z.string()),
  ok: nullable(z.boolean()),
  last_success_at: nullable(z.string()),
});

const ingestState = z.object({
  items: z.array(itemRow),
  injuries: z.array(injuryRowSchema).nullable(),
  runs: z.record(z.string(), runRow.extend({ detail: z.record(z.string(), sourceRun).default({}) })),
});

/** The items of the last `since`, the injury list as last read (null before the first read), and the runs. */
export async function readIngestState(w: Writer, since: string) {
  const raw = await call("brief_ingest_state", w.db.rpc("brief_ingest_state", { token: w.token, items_since: since }));
  const state = ingestState.parse(raw);
  return {
    items: state.items.map(toItem),
    injuries: state.injuries?.map(toInjury),
    runs: state.runs,
  };
}

/** When `job` last finished without a failed source, if it ever has. */
export async function lastSuccessAt(w: Writer, job: string): Promise<Date | undefined> {
  // Items since now: none, so this reads little more than the runs.
  const at = (await readIngestState(w, new Date().toISOString())).runs[job]?.last_success_at;
  return at ? new Date(at) : undefined;
}

/**
 * Starts a run unless one is going or one started less than `minGapSeconds` ago. A run that never finished
 * counts as over after `staleSeconds` (longer than a function may run).
 */
export function claimRun(w: Writer, job: string, minGapSeconds: number, staleSeconds = 330): Promise<boolean> {
  return call(
    "claim_brief_run",
    w.db.rpc("claim_brief_run", { token: w.token, job, min_gap_seconds: minGapSeconds, stale_seconds: staleSeconds }),
  );
}

export async function finishRun(w: Writer, job: string, ok: boolean, detail: Record<string, SourceRun>) {
  await call("finish_brief_run", w.db.rpc("finish_brief_run", { token: w.token, job, ok, detail }));
}

const CHUNK = 200;

export async function saveItems(w: Writer, items: NewsItem[]): Promise<void> {
  for (let i = 0; i < items.length; i += CHUNK)
    await call(
      "add_news_items",
      w.db.rpc("add_news_items", {
        token: w.token,
        items: items.slice(i, i + CHUNK).map((it) => ({
          id: it.id,
          source: it.source,
          kind: it.kind,
          topic: it.topic,
          title: it.title.slice(0, 500),
          summary: it.summary?.slice(0, 2000) ?? null,
          url: it.url ?? null,
          published_at: it.publishedAt,
          byline: it.byline?.slice(0, 200) ?? null,
          reporter: it.reporter ?? null,
          paywalled: Boolean(it.paywalled),
          players: it.players,
          teams: it.teams,
          game_id: it.gameId ?? null,
          body: it.body?.slice(0, 100_000) ?? null,
        })),
      }),
    );
}

/** Stores translations (translate.ts), each only while its item still has the title that was translated. */
export async function saveTranslations(
  w: Writer,
  rows: { id: string; title: string; titleZh: string; summaryZh?: string; model: string }[],
): Promise<number> {
  if (!rows.length) return 0;
  return call(
    "save_news_translations",
    w.db.rpc("save_news_translations", {
      token: w.token,
      rows: rows.map((r) => ({
        id: r.id,
        title: r.title.slice(0, 500),
        title_zh: r.titleZh,
        summary_zh: r.summaryZh ?? "",
        model: r.model,
      })),
    }),
  );
}

export async function replaceStories(w: Writer, since: string, stories: Story[]): Promise<void> {
  await call(
    "replace_stories",
    w.db.rpc("replace_stories", {
      token: w.token,
      since,
      stories: stories.map((s) => ({
        id: s.id,
        topic: s.topic,
        status: s.status,
        headline_id: s.headlineId,
        players: s.players,
        teams: s.teams,
        game_id: s.gameId ?? null,
        first_at: s.firstAt,
        last_at: s.lastAt,
        first_reporter: s.firstReporter ?? null,
        outlets: s.outlets,
        score: s.score,
        heat: { ...s.heat },
        items: s.items,
      })),
    }),
  );
}

export async function saveInjuries(w: Writer, snapshot: InjuryRow[], changes: InjuryChange[]): Promise<void> {
  await call(
    "save_injuries",
    w.db.rpc("save_injuries", {
      token: w.token,
      snapshot: snapshot.map((r) => ({
        player_id: r.playerId,
        team_id: r.teamId,
        name: r.name,
        status: r.status,
        injury: r.injury ?? null,
        detail: r.detail ?? null,
        side: r.side ?? null,
        return_date: r.returnDate ?? null,
        comment: r.comment ?? null,
        reported_at: r.reportedAt ?? null,
      })),
      changes: changes.map((c) => ({
        player_id: c.playerId,
        team_id: c.teamId,
        name: c.name,
        from_status: c.from ?? null,
        to_status: c.to ?? null,
        injury: c.injury ?? null,
        comment: c.comment ?? null,
        // The same instant as the change's item id, so the page finds one from the other.
        changed_at: c.at,
      })),
    }),
  );
}

export async function saveEpisodes(w: Writer, episodes: MediaEpisode[]): Promise<void> {
  for (let i = 0; i < episodes.length; i += CHUNK)
    await call(
      "add_media_episodes",
      w.db.rpc("add_media_episodes", {
        token: w.token,
        episodes: episodes.slice(i, i + CHUNK).map((e) => ({
          id: e.id,
          source: e.source,
          kind: e.kind,
          title: e.title.slice(0, 500),
          url: e.url,
          published_at: e.publishedAt,
          duration_seconds: e.durationSeconds ?? null,
          players: e.players,
          teams: e.teams,
        })),
      }),
    );
}

export async function savePerformances(w: Writer, list: Performance[]): Promise<void> {
  if (!list.length) return;
  await call(
    "save_performances",
    w.db.rpc("save_performances", {
      token: w.token,
      perfs: list.map((p) => ({
        game_id: p.gameId,
        player_id: p.playerId,
        team_id: p.teamId,
        opponent_id: p.opponentId,
        played_at: p.playedAt,
        line: { ...p.line },
        game_score: p.gameScore,
        flags: p.flags,
      })),
    }),
  );
}

export async function setState(w: Writer, key: string, value: unknown): Promise<void> {
  await call("set_brief_state", w.db.rpc("set_brief_state", { token: w.token, key, value: value as never }));
}

export async function prune(w: Writer): Promise<void> {
  await call("prune_brief", w.db.rpc("prune_brief", { token: w.token }));
}

/* Reading, as the signed-in reader. */

const storyRow = z.object({
  id: z.string(),
  topic: itemRow.shape.topic,
  status: z.enum(["report", "official"]),
  headline_id: z.string(),
  players: z.array(z.string()),
  teams: z.array(z.string()),
  game_id: nullable(z.string()),
  first_at: z.string(),
  last_at: z.string(),
  first_reporter: nullable(z.string()),
  outlets: z.number(),
  score: z.number(),
  heat: z.object({ zh: z.number().optional(), x: z.number().optional() }).loose(),
  items: z.array(itemRow),
});

const changeRow = z.object({
  player_id: z.string(),
  team_id: z.string(),
  name: z.string(),
  from_status: nullable(z.string()),
  to_status: nullable(z.string()),
  injury: nullable(z.string()),
  comment: nullable(z.string()),
  changed_at: z.string(),
});

const performanceRow = z.object({
  game_id: z.string(),
  player_id: z.string(),
  team_id: z.string(),
  opponent_id: z.string(),
  played_at: z.string(),
  line: z.object({
    pts: z.number(),
    reb: z.number(),
    ast: z.number(),
    stl: z.number(),
    blk: z.number(),
    fgm: z.number(),
    fga: z.number(),
    tpm: z.number(),
    tpa: z.number(),
    ftm: z.number(),
    fta: z.number(),
    tov: z.number(),
    min: z.number(),
    score: z.tuple([z.number(), z.number()]),
    won: z.boolean(),
  }),
  game_score: z.number(),
  flags: z.array(z.string()),
});

const episodeRow = z.object({
  id: z.string(),
  source: z.string(),
  kind: z.enum(["podcast", "video"]),
  title: z.string(),
  url: z.string(),
  published_at: z.string(),
  duration_seconds: nullable(z.number()),
  players: z.array(z.string()),
  teams: z.array(z.string()),
});

const xTrendsState = z.object({
  fetchedAt: z.string().optional(),
  items: z.array(
    z.object({
      title: z.string(),
      url: z.string(),
      rank: z.number(),
      players: z.array(z.string()),
      teams: z.array(z.string()),
    }),
  ),
});
type XTrends = z.infer<typeof xTrendsState>;

const view = z.object({
  stories: z.array(storyRow),
  injuries: z.array(injuryRowSchema),
  changes: z.array(changeRow),
  performances: z.array(performanceRow),
  media: z.array(episodeRow),
  runs: z.array(runRow),
  state: z.record(z.string(), z.object({ value: z.unknown(), updated_at: z.string() })),
});

export interface StoredBrief {
  stories: (Story & { itemRows: NewsItem[] })[];
  injuries: InjuryRow[];
  changes: InjuryChange[];
  performances: Performance[];
  media: MediaEpisode[];
  /** When each job last finished well (ISO), e.g. runs.news. */
  runs: Record<string, { finishedAt?: string; lastSuccessAt?: string; startedAt?: string }>;
  /** The hot lists' trends, ranked and explained (trend-job.ts), as stored. */
  trendState?: unknown;
  xTrends?: XTrends & { updatedAt: string };
  /** Short takes on fresh big trades (trade-card.ts), written by the news job. */
  tradeCards: TradeCards;
  /** Where the news job's translations are (translate.ts), as stored. */
  translateState?: unknown;
  /** 今日要点's digest and when it was asked for (digest.ts), as stored. */
  digestState?: unknown;
}

const EMPTY: StoredBrief = {
  stories: [],
  injuries: [],
  changes: [],
  performances: [],
  media: [],
  runs: {},
  tradeCards: EMPTY_CARDS,
};

/** The stored brief as the signed-in reader may see it. Empty when Supabase isn't set up. */
export async function readBrief(since: {
  stories: string;
  changes: string;
  performances: string;
  media: string;
}): Promise<StoredBrief> {
  const db = await createClient();
  if (!db) return EMPTY;
  const raw = await call(
    "brief_view",
    db.rpc("brief_view", {
      stories_since: since.stories,
      changes_since: since.changes,
      performances_since: since.performances,
      media_since: since.media,
    }),
  );
  return parseBrief(raw);
}

/** When the injury change history starts (ISO): its oldest change, kept 60 days; undefined with none yet. */
export async function injuryHistoryStart(): Promise<string | undefined> {
  const db = await createClient();
  if (!db) return undefined;
  const { data, error } = await db
    .from("injury_changes")
    .select("changed_at")
    .order("changed_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Brief: reading when the injury changes start failed: ${error.message}`);
  return data ? new Date(data.changed_at).toISOString() : undefined;
}

/**
 * The roster moves about any of `teams` that moved since then, newest first, with every item and its text (ESPN's
 * story text included, which the brief itself never shows): a prep's recent trades. The signed-in reader's read.
 */
export async function readMoves(teams: string[], since: string, limit = 20): Promise<StoredBrief["stories"]> {
  const db = await createClient();
  if (!db || teams.length === 0) return [];
  const stories = await call(
    "stories",
    db
      .from("stories")
      .select(
        "id, topic, status, headline_id, players, teams, game_id, first_at, last_at, first_reporter, outlets, score, heat",
      )
      .in("topic", ["trade", "signing", "release", "extension"])
      .overlaps("teams", teams)
      .gte("last_at", since)
      .order("first_at", { ascending: false })
      .limit(limit),
  );
  if (!stories.length) return [];
  const links = await call(
    "story_items",
    db
      .from("story_items")
      .select("story_id, item_id")
      .in(
        "story_id",
        stories.map((s) => s.id),
      ),
  );
  // In batches: a big trade has dozens of items, and the ids go in the URL.
  const ids = [...new Set(links.map((l) => l.item_id))];
  const batches = Array.from({ length: Math.ceil(ids.length / 80) }, (_, i) => ids.slice(i * 80, i * 80 + 80));
  const items = (
    await Promise.all(batches.map((batch) => call("news_items", db.from("news_items").select("*").in("id", batch))))
  ).flat();
  const byId = new Map(items.map((i) => [i.id, toItem(itemRow.parse(i))]));
  return stories.map((raw) => {
    const s = storyRow.omit({ items: true }).parse(raw);
    const rows = links.flatMap((l) => (l.story_id === s.id && byId.get(l.item_id)) || []);
    rows.sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
    return {
      id: s.id,
      topic: s.topic,
      status: s.status,
      headlineId: s.headline_id,
      players: s.players,
      teams: s.teams,
      gameId: s.game_id,
      firstAt: new Date(s.first_at).toISOString(),
      lastAt: new Date(s.last_at).toISOString(),
      firstReporter: s.first_reporter,
      outlets: s.outlets,
      score: s.score,
      heat: s.heat,
      items: rows.map((i) => i.id),
      itemRows: rows,
    };
  });
}

/** The stories and injury changes since then, as Today shows them, for the news job's notifications (push_brief). */
export async function readBriefAsWriter(w: Writer, since: { stories: string; changes: string }): Promise<StoredBrief> {
  const raw = await call(
    "push_brief",
    w.db.rpc("push_brief", { token: w.token, stories_since: since.stories, changes_since: since.changes }),
  );
  return parseBrief(raw);
}

function parseBrief(raw: unknown): StoredBrief {
  const parsed = view.safeParse(raw);
  if (!parsed.success) throw new Error(`Brief: brief_view changed shape\n${parsed.error.message}`);
  const v = parsed.data;
  const trends = v.state["x-trends"];
  const x = trends ? xTrendsState.safeParse(trends.value) : undefined;
  return {
    stories: v.stories.map((s) => ({
      id: s.id,
      topic: s.topic,
      status: s.status,
      headlineId: s.headline_id,
      players: s.players,
      teams: s.teams,
      gameId: s.game_id,
      firstAt: new Date(s.first_at).toISOString(),
      lastAt: new Date(s.last_at).toISOString(),
      firstReporter: s.first_reporter,
      outlets: s.outlets,
      score: s.score,
      heat: s.heat,
      items: s.items.map((i) => i.id),
      itemRows: s.items.map(toItem),
    })),
    injuries: v.injuries.map(toInjury),
    changes: v.changes.map((c) => ({
      playerId: c.player_id,
      teamId: c.team_id,
      name: c.name,
      from: c.from_status,
      to: c.to_status,
      injury: c.injury,
      comment: c.comment,
      at: new Date(c.changed_at).toISOString(),
    })),
    performances: v.performances.map((p) => ({
      gameId: p.game_id,
      playerId: p.player_id,
      teamId: p.team_id,
      opponentId: p.opponent_id,
      playedAt: new Date(p.played_at).toISOString(),
      line: p.line,
      gameScore: p.game_score,
      flags: p.flags as Performance["flags"],
    })),
    media: v.media.map((m) => ({
      id: m.id,
      source: m.source,
      kind: m.kind,
      title: m.title,
      url: m.url,
      publishedAt: new Date(m.published_at).toISOString(),
      durationSeconds: m.duration_seconds,
      players: m.players,
      teams: m.teams,
    })),
    runs: Object.fromEntries(
      v.runs.map((r) => [
        r.job,
        { finishedAt: r.finished_at, lastSuccessAt: r.last_success_at, startedAt: r.started_at },
      ]),
    ),
    trendState: v.state["trend-digest"]?.value,
    xTrends: x?.success ? { ...x.data, updatedAt: trends!.updated_at } : undefined,
    tradeCards: readTradeCards(v.state["trade-cards"]?.value),
    translateState: v.state["news-zh"]?.value,
    digestState: v.state["news-digest"]?.value,
  };
}

/* Commentators' takes (supabase/migrations/0018_commentator_takes.sql), as the signed-in reader may see them. */

const digestRow = z.object({
  episode_id: z.string(),
  source: z.string(),
  takes: z.unknown(),
  players: z.array(z.string()),
  teams: z.array(z.string()),
  model: nullable(z.string()),
  generated_at: nullable(z.string()),
  title: z.string(),
  url: z.string(),
  published_at: z.string(),
  duration_seconds: nullable(z.number()),
});

/** An episode's digest: its takes (AI-generated, by `model` at `generatedAt`) and the episode. */
export interface StoredDigest {
  episodeId: string;
  source: string;
  takes: StoredTake[];
  model?: string;
  generatedAt?: string;
  title: string;
  url: string;
  publishedAt: string;
}

/**
 * Digests of episodes published since `since`, newest first, about `player` or `team` when given. Empty when
 * Supabase isn't set up.
 */
export async function readTakes(filter: {
  since: string;
  player?: string;
  team?: string;
  max: number;
}): Promise<StoredDigest[]> {
  const db = await createClient();
  if (!db) return [];
  const { data, error } = await db.rpc("takes_view", {
    since: filter.since,
    player: filter.player ?? null,
    team: filter.team ?? null,
    max_count: filter.max,
  });
  if (error) {
    throw new Error(`Brief: takes_view failed: ${JSON.stringify(error)}`);
  }
  const rows = z.array(digestRow).safeParse(data);
  if (!rows.success) throw new Error(`Brief: takes_view changed shape\n${rows.error.message}`);
  return rows.data.map((r) => ({
    episodeId: r.episode_id,
    source: r.source,
    takes: storedTakes(r.takes),
    model: r.model,
    generatedAt: r.generated_at ? new Date(r.generated_at).toISOString() : undefined,
    title: r.title,
    url: r.url,
    publishedAt: new Date(r.published_at).toISOString(),
  }));
}

/**
 * Outlets whose off-court reports the player page shows: newsrooms that report, not aggregators of rumors (Hoops
 * Rumors and RealGM relay others' scoops, so they are left out).
 */
const REPORTING_OUTLETS = ["espn", "athletic", "cbs", "yahoo"] as const;

/**
 * The brief's off-court news items that name a player, newest first: what reputable outlets published about him
 * (the last 60 days the brief keeps), each with its link. The signed-in reader's read; empty without Supabase.
 */
export async function readPlayerReports(playerId: string, limit = 6): Promise<NewsItem[]> {
  const db = await createClient();
  if (!db) return [];
  const rows = await call(
    "news_items",
    db
      .from("news_items")
      .select("*")
      .contains("players", [playerId])
      .eq("topic", "offcourt")
      .eq("kind", "news")
      .in("source", [...REPORTING_OUTLETS])
      .not("url", "is", null)
      .order("published_at", { ascending: false })
      .limit(limit),
  );
  return rows.map((r) => toItem(itemRow.parse(r)));
}

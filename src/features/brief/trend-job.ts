/**
 * The trends of the hot lists, ranked and explained, in the news job: the Trending page's lead card reads what this
 * stores (brief_state "trend-digest"), so a page view never reads a list or asks a model.
 *
 * Each scheduled run makes the digest from the lists the run read (src/features/trending/digest.ts), grounds each
 * trend in the run's stories and the last day and a half's box scores (trend-summary.ts), and asks Gemini for the
 * summaries that are due: one request for all of them, on the free tier's cheapest model, at most once a run while
 * one of the page's first trends waits and once an hour otherwise, 40 a day at most. Nothing is asked without
 * GEMINI_API_KEY, out of quota, or during a live window (src/features/schedule/live-window.ts), when the post-game
 * tool has the free quota; the digest is stored either way, and the first run after the window catches up.
 */
import "server-only";

import { playerCountry } from "@/features/players/country";
import { siteZhNames } from "@/i18n/site-zh-names";
import type { PlatformTrends } from "@/features/trending/api";
import {
  type DigestInput,
  digestTrends,
  type StoredDigest,
  type StoredTrend,
  topTrends,
} from "@/features/trending/digest";
import { liveBusyUntil } from "@/features/schedule/live";
import { teamExtra } from "@/i18n/names";
import { playerEnName, playerZhName } from "@/i18n/player-names";
import { geminiClient, ThinkingLevel } from "@/lib/gemini/client";
import { dayInZone } from "@/lib/format";
import { retryAt } from "@/lib/gemini/quota";
import type { BoxScore, Game } from "@/lib/nba/types";
import type { NewsItem, Story } from "./model";
import { setState, type Writer } from "./store";
import { type NameEntry, shortName } from "./translate";
import {
  BATCH_SIZE,
  factsFor,
  groundEvents,
  hashFacts,
  isDue,
  nextMemo,
  pendingTrends,
  readMemo,
  readSummaries,
  SUMMARIZE_FIRST,
  SUMMARY_MODELS,
  SUMMARY_SCHEMA,
  SUMMARY_SYSTEM,
  summaryPrompt,
  type SummaryAnswer,
  type TrendFacts,
} from "./trend-summary";

const TREND_STATE = "trend-digest";

/** Most a request may take on one model, so the news run stays well inside its time. */
const TIMEOUT_MS = 45_000;

const status = (error: unknown) =>
  typeof error === "object" && error && "status" in error ? Number((error as { status: unknown }).status) : 0;

function nameEntries(players: string[], teams: string[]): NameEntry[] {
  const p = players.slice(0, 6).flatMap((id) => {
    const en = playerEnName(id);
    const zh = playerZhName(id);
    return en && zh ? [{ en, zh, ...shortName(en, zh) }] : [];
  });
  const t = teams.slice(0, 4).flatMap((id) => {
    const x = teamExtra(id);
    return x ? [{ en: x.enShort, zh: x.zhShort, enShort: x.enShort, zhShort: x.zhShort }] : [];
  });
  return [...p, ...t];
}

export interface TrendRun {
  trends: number;
  summarized: number;
  /** Why nothing was asked: nothing due, no key, a live window, out of quota. */
  skipped?: string;
}

/** Makes and stores the digest, with the summaries that are due. Never throws (logged). */
export async function updateTrends(
  w: Writer,
  input: {
    lists: PlatformTrends[];
    stories: (Story & { itemRows: NewsItem[] })[];
    games: Game[];
    boxes: BoxScore[];
    /** The digest as last stored, for what it remembers. */
    stored: unknown;
    fame: (playerId: string) => number;
  },
  now: Date,
): Promise<TrendRun> {
  try {
    const t = now.getTime();
    const inputs: DigestInput[] = input.lists.flatMap((l) =>
      l.items.map((i) => ({ ...i, platform: l.platform, listSize: Math.max(l.total, l.items.length) })),
    );
    const events = groundEvents(
      input.stories,
      input.games,
      input.boxes,
      { player: playerEnName, team: (id) => teamExtra(id)?.enShort },
      t,
    );
    const clusters = digestTrends(inputs, events, {
      fame: input.fame,
      local: (id) => playerCountry(id) === "CN",
      now: t,
    });
    const { top, rest } = topTrends(clusters);
    const ordered = [...top, ...rest];

    // The first trends that something explains, with what explains them.
    const explained: TrendFacts[] = ordered
      .filter((c) => !c.low)
      .slice(0, SUMMARIZE_FIRST)
      .flatMap((c) => {
        const facts = c.anchor ? factsFor(c.anchor, events) : undefined;
        if (!facts?.length) return [];
        return [
          {
            id: c.id,
            term: c.entries[0].title,
            also: c.entries.slice(1, 4).map((e) => e.title),
            facts,
            names: nameEntries(c.players, c.teams),
          },
        ];
      });
    const topIds = new Set(top.map((c) => c.id));

    const memoBefore = readMemo((input.stored as { memo?: unknown } | undefined)?.memo);
    const pacificDay = dayInZone(now, "America/Los_Angeles");
    const pending = pendingTrends(explained, memoBefore);
    let memo = memoBefore;
    let summarized = 0;
    let skipped: string | undefined;
    if (
      !isDue({ top: pending.filter((p) => topIds.has(p.id)).length, total: pending.length }, memoBefore, t, pacificDay)
    )
      skipped = pending.length ? "not due" : "nothing new";
    else if (!geminiClient()) skipped = "no key";
    else {
      const busy = await liveBusyUntil(w).catch((error: unknown) => {
        // Unknown counts as no window, as for the trade cards and the headlines.
        console.error("Brief: reading the live window failed", error);
        return undefined;
      });
      if (busy) {
        console.log(`Brief: ${pending.length} trend summaries wait for the live window to end at ${busy}`);
        skipped = "live window";
      } else {
        const batch = pending.slice(0, BATCH_SIZE);
        const answer = await ask(geminiClient()!, batch).catch((error: unknown) => {
          console.error("Brief: asking for the trend summaries failed", error);
          return { busy: true } as const;
        });
        const written: { trend: TrendFacts; answer: SummaryAnswer; model: string }[] = [];
        let bad: TrendFacts[] = [];
        if ("raw" in answer) {
          const about = new Map(ordered.map((c) => [c.id, c]));
          const read = readSummaries(answer.raw, batch, (zh, i) => siteZhNames(zh, about.get(batch[i].id)));
          for (const trend of batch) {
            const a = read.ok.get(trend.id);
            if (a) written.push({ trend, answer: a, model: answer.model });
          }
          bad = batch.filter((b) => read.bad.includes(b.id));
          summarized = written.length;
        } else skipped = "retryAt" in answer ? `out of quota until ${answer.retryAt}` : "busy";
        memo = nextMemo(memoBefore, {
          now: now.toISOString(),
          pacificDay,
          // A busy model was asked too: the gap keeps a failing model from being asked every run.
          asked: true,
          written,
          bad,
          retryAt: "retryAt" in answer ? answer.retryAt : undefined,
          current: ordered.map((c) => c.id),
        });
      }
    }
    if (memo === memoBefore)
      memo = nextMemo(memoBefore, {
        now: now.toISOString(),
        pacificDay,
        asked: false,
        written: [],
        bad: [],
        retryAt: memoBefore.retryAt,
        current: ordered.map((c) => c.id),
      });

    const explainedIds = new Map(explained.map((e) => [e.id, e]));
    const trends: StoredTrend[] = ordered.map((c) => {
      const s = memo.summaries[c.id];
      const facts = explainedIds.get(c.id);
      return {
        ...c,
        top: topIds.has(c.id),
        // Written from older facts, it still says what happened until the new one is written.
        ...(s && !s.unclear && s.zh && s.en && { summary: { zh: s.zh, en: s.en, model: s.model, at: s.at } }),
        ...(s?.unclear && facts && s.hash === hashFacts(facts.facts) && { unclear: true }),
      };
    });
    const digest: StoredDigest & { memo: typeof memo } = { at: now.toISOString(), trends, memo };
    await setState(w, TREND_STATE, digest);
    return { trends: trends.length, summarized, ...(skipped && { skipped }) };
  } catch (error) {
    console.error("Brief: the trend digest failed", error);
    return { trends: 0, summarized: 0, skipped: "failed" };
  }
}

/**
 * One batch, on the first model that answers: its JSON (undefined when it isn't), or when the quota comes back
 * (every model out of it), or busy (try again later).
 */
async function ask(
  ai: NonNullable<ReturnType<typeof geminiClient>>,
  batch: TrendFacts[],
): Promise<{ raw: unknown; model: string } | { retryAt: string } | { busy: true }> {
  const prompt = summaryPrompt(batch);
  let quota: string | undefined;
  for (const model of SUMMARY_MODELS) {
    try {
      const res = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          systemInstruction: SUMMARY_SYSTEM,
          responseMimeType: "application/json",
          responseJsonSchema: SUMMARY_SCHEMA,
          temperature: 0.2,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          maxOutputTokens: 8_192,
          abortSignal: AbortSignal.timeout(TIMEOUT_MS),
        },
      });
      const text = res.text;
      const used = res.modelVersion ?? model;
      try {
        return { raw: text ? JSON.parse(text) : undefined, model: used };
      } catch {
        return { raw: undefined, model: used };
      }
    } catch (error) {
      // Out of quota or busy: the fallback model (its own quota), else a later run.
      const code = status(error);
      quota = code === 429 ? retryAt(error instanceof Error ? error.message : String(error), Date.now()) : undefined;
      if ([429, 500, 503, 504].includes(code) || (error instanceof Error && error.name === "TimeoutError")) continue;
      throw error;
    }
  }
  return quota ? { retryAt: quota } : { busy: true };
}

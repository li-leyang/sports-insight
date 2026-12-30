/**
 * Translates the news into Chinese in the news job (translate.ts): a request or two a run at most, each for many
 * items, on the free tier's cheapest model. Nothing without GEMINI_API_KEY; busy, the fallback model, then the
 * next run; out of quota, nothing until the quota comes back. During a live window
 * (src/features/schedule/live-window.ts) it waits, as the trade cards do (trade-card-job.ts), so the post-game
 * tool has the free quota; the first run after the window catches up.
 */
import "server-only";

import { teamExtra } from "@/i18n/names";
import { playerEnName, playerZhName } from "@/i18n/player-names";
import { liveBusyUntil } from "@/features/schedule/live";
import { geminiClient, ThinkingLevel } from "@/lib/gemini/client";
import { retryAt } from "@/lib/gemini/quota";
import type { NewsItem, Story } from "./model";
import { saveTranslations, setState, type Writer } from "./store";
import {
  batchesOf,
  type BatchEntry,
  isDue,
  type NameEntry,
  nextState,
  pendingItems,
  readTranslations,
  readTranslateState,
  shortName,
  TRANSLATE_MODELS,
  TRANSLATE_SCHEMA,
  TRANSLATE_SYSTEM,
  translatePrompt,
} from "./translate";

/** Most a request may take on one model, so the news run stays well inside its time. */
const TIMEOUT_MS = 40_000;

const status = (error: unknown) =>
  typeof error === "object" && error && "status" in error ? Number((error as { status: unknown }).status) : 0;

/** The players and teams an item is about, with the site's Chinese names. */
function namesOf(item: NewsItem): NameEntry[] {
  const players = item.players.slice(0, 6).flatMap((id) => {
    const en = playerEnName(id);
    const zh = playerZhName(id);
    return en && zh ? [{ en, zh, ...shortName(en, zh) }] : [];
  });
  const teams = item.teams.slice(0, 4).flatMap((id) => {
    const t = teamExtra(id);
    return t ? [{ en: t.enShort, zh: t.zhShort, enShort: t.enShort, zhShort: t.zhShort }] : [];
  });
  return [...players, ...teams];
}

export interface TranslateResult {
  translated: number;
  /** Why nothing was asked: nothing due, no key, a live window, out of quota. */
  skipped?: string;
}

/** Translates what is due; returns how many items it stored. Never throws (logged). */
export async function translateNews(
  w: Writer,
  stories: (Story & { itemRows: NewsItem[] })[],
  stateValue: unknown,
  now: Date,
): Promise<TranslateResult> {
  try {
    const state = readTranslateState(stateValue);
    const pending = pendingItems(stories, now.getTime(), state);
    if (!isDue(pending.length, state, now.getTime())) return { translated: 0, skipped: "not due" };
    const ai = geminiClient();
    if (!ai) return { translated: 0, skipped: "no key" };
    const busy = await liveBusyUntil(w).catch((error: unknown) => {
      // Unknown counts as no window, as for the trade cards.
      console.error("Brief: reading the live window failed", error);
      return undefined;
    });
    if (busy) {
      console.log(`Brief: translating ${pending.length} items waits for the live window to end at ${busy}`);
      return { translated: 0, skipped: "live window" };
    }
    let translated = 0;
    let quotaUntil: string | undefined;
    const bad: string[] = [];
    try {
      for (const items of batchesOf(pending)) {
        const batch: BatchEntry[] = items.map((item) => ({ item, names: namesOf(item) }));
        const answer = await ask(ai, batch);
        if ("retryAt" in answer) {
          quotaUntil = answer.retryAt;
          break;
        }
        if ("busy" in answer) break;
        // An answer that isn't JSON counts against every item in it.
        const read = readTranslations(answer.raw, batch);
        bad.push(...read.bad);
        const rows = items.flatMap((item) => {
          const zh = read.ok.get(item.id);
          return zh
            ? [{ id: item.id, title: item.title, titleZh: zh.title, summaryZh: zh.summary, model: answer.model }]
            : [];
        });
        translated += await saveTranslations(w, rows);
      }
    } finally {
      // Even when saving failed: the next request waits its turn, so a failing save doesn't spend the quota.
      await setState(
        w,
        "news-zh",
        nextState(state, { asked: now.toISOString(), bad, pending: pending.map((i) => i.id), retryAt: quotaUntil }),
      );
    }
    return { translated, ...(quotaUntil && { skipped: `out of quota until ${quotaUntil}` }) };
  } catch (error) {
    console.error("Brief: translating the news failed", error);
    return { translated: 0, skipped: "failed" };
  }
}

/**
 * One batch, on the first model that answers: its JSON (undefined when it isn't), or when the quota comes back
 * (every model out of it), or busy (try again next run).
 */
async function ask(
  ai: NonNullable<ReturnType<typeof geminiClient>>,
  batch: BatchEntry[],
): Promise<{ raw: unknown; model: string } | { retryAt: string } | { busy: true }> {
  const prompt = translatePrompt(batch);
  let quota: string | undefined;
  for (const model of TRANSLATE_MODELS) {
    try {
      const res = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          systemInstruction: TRANSLATE_SYSTEM,
          responseMimeType: "application/json",
          responseJsonSchema: TRANSLATE_SCHEMA,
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
      // Out of quota or busy: the fallback model (its own quota), else the next run.
      const code = status(error);
      quota = code === 429 ? retryAt(error instanceof Error ? error.message : String(error), Date.now()) : undefined;
      if ([429, 500, 503, 504].includes(code) || (error instanceof Error && error.name === "TimeoutError")) continue;
      throw error;
    }
  }
  return quota ? { retryAt: quota } : { busy: true };
}

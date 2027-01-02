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
import { siteZhNames } from "@/i18n/site-zh-names";
import { liveBusyUntil } from "@/features/schedule/live";
import { geminiClient } from "@/lib/gemini/client";
import { askJson } from "./ask-json";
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

/** The players and teams an item is about, with the site's Chinese names. */
export function namesOf(item: Pick<NewsItem, "players" | "teams">): NameEntry[] {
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
        const answer = await askJson(ai, {
          models: TRANSLATE_MODELS,
          system: TRANSLATE_SYSTEM,
          prompt: translatePrompt(batch),
          schema: TRANSLATE_SCHEMA,
        });
        if ("retryAt" in answer) {
          quotaUntil = answer.retryAt;
          break;
        }
        if ("busy" in answer) break;
        // An answer that isn't JSON counts against every item in it.
        // The site's names for any the model left in English, before the checks.
        const read = readTranslations(answer.raw, batch, (zh, i) => siteZhNames(zh, items[i]));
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

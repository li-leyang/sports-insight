/**
 * Writes the trade card (trade-card.ts) for a fresh big trade, in the news job: one Gemini request a trade, on the
 * free tier the prep uses, from what the outlets wrote and the site's contracts. Nothing without GEMINI_API_KEY;
 * out of quota or busy, the next run tries again; a bad answer twice, and the trade goes without one. During a
 * live window (src/features/schedule/live-window.ts) it waits, the trade marked neither done nor failed, so the
 * post-game tool has the free quota; the first run after the window writes it (a trade is fresh for a day).
 */
import "server-only";

import { capStanding, currentContract } from "@/features/salaries/api";
import { teamExtra, teamName } from "@/i18n/names";
import { playerEnName, playerZhName } from "@/i18n/player-names";
import { siteZhNames } from "@/i18n/site-zh-names";
import { liveBusyUntil } from "@/features/schedule/live";
import { geminiClient } from "@/lib/gemini/client";
import type { NewsItem, Story } from "./model";
import { sourceOf } from "./sources";
import { type Writer, setState } from "./store";
import {
  type CardPlayer,
  type CardTeam,
  mapCardText,
  parseTradeCard,
  TRADE_CARD_SCHEMA,
  TRADE_CARD_SYSTEM,
  tradeCardPrompt,
  tradeToCard,
  type TradeCards,
  withCard,
  withFailure,
} from "./trade-card";
import { numberFormat } from "@/lib/intl";

/** The free tier's strongest model, then its own-quota fallback (as for preps, src/features/prep/provider.ts). */
const MODELS = ["gemini-helium", "gemini-3.5-flash-lite"];

/** Most a card may take, so the news run stays well inside its time. */
const TIMEOUT_MS = 90_000;

const status = (error: unknown) =>
  typeof error === "object" && error && "status" in error ? Number((error as { status: unknown }).status) : 0;

const LINE_EN = {
  minimum: "minimum team salary",
  cap: "cap",
  tax: "tax line",
  firstApron: "first apron",
  secondApron: "second apron",
} as const;

const money = (n: number) => `$${numberFormat("en-US").format(Math.round(n))}`;
const season = (end: number) => `${end - 1}-${String(end % 100).padStart(2, "0")}`;

/** Writes a card for the trade that should have one, if any; returns whether it wrote one. Never throws. */
export async function writeTradeCard(
  w: Writer,
  stories: (Story & { itemRows: NewsItem[] })[],
  cards: TradeCards,
  fame: (playerId: string) => number,
  today: string,
  now: Date,
): Promise<boolean> {
  const story = tradeToCard(stories, cards, fame, now.getTime());
  const ai = story && geminiClient();
  if (!story || !ai) return false;
  const busy = await liveBusyUntil(w).catch((error: unknown) => {
    // Unknown counts as no window: a card now and then is better than none while the windows can't be read.
    console.error("Brief: reading the live window failed", error);
    return undefined;
  });
  if (busy) {
    console.log(`Brief: the trade card for ${story.id} waits for the live window to end at ${busy}`);
    return false;
  }
  try {
    const cap = await capStanding(story.teams.slice(0, 4), today).catch(() => undefined);
    const teams: CardTeam[] = story.teams.slice(0, 4).map((id) => {
      const t = cap?.teams.find((x) => x.team === id);
      const over = t?.position?.over;
      return {
        id,
        en: teamName({ id, name: teamExtra(id)?.enShort ?? id }, "en", true),
        zh: teamName({ id, name: id }, "zh"),
        payroll: t && `${money(t.payroll)}${over ? `, over the ${LINE_EN[over]}` : ""}`,
      };
    });
    const players: CardPlayer[] = story.players.slice(0, 8).map((id) => {
      const c = currentContract(id, today);
      const later = (c?.future ?? []).map(
        (y) => `${season(y.end)} ${money(y.salary)}${y.option ? ` (${y.option} option)` : ""}`,
      );
      return {
        name: playerEnName(id) ?? id,
        zh: playerZhName(id),
        contract: c && [`${money(c.salary)} this season`, ...later].join("; "),
      };
    });
    const levels = cap?.levels;
    const capLines =
      levels &&
      `cap ${money(levels.cap)}, tax ${money(levels.tax)}, first apron ${money(levels.firstApron)}, second apron ${money(levels.secondApron)}`;
    const prompt = tradeCardPrompt(story, teams, players, capLines, (id) => sourceOf(id)?.name ?? id);
    for (const model of MODELS) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          config: {
            systemInstruction: TRADE_CARD_SYSTEM,
            responseMimeType: "application/json",
            responseJsonSchema: TRADE_CARD_SCHEMA,
            temperature: 0.3,
            // A short card needs little thinking: a small budget keeps it to about a minute, not two.
            thinkingConfig: { thinkingBudget: 1_024 },
            maxOutputTokens: 16_384,
            abortSignal: AbortSignal.timeout(TIMEOUT_MS),
          },
        });
        const parsed = res.text ? parseTradeCard(JSON.parse(res.text), story.teams) : undefined;
        // The site's names for any the model left in English.
        const card = parsed && { ...parsed, zh: mapCardText(parsed.zh, (s) => siteZhNames(s, story)) };
        if (!card) {
          await setState(w, "trade-cards", withFailure(cards, story.id));
          return false;
        }
        const at = now.toISOString();
        await setState(
          w,
          "trade-cards",
          withCard(cards, { storyId: story.id, model: res.modelVersion ?? model, at, ...card }),
        );
        return true;
      } catch (error) {
        // Out of quota or busy: the next model, else the next run.
        if ([429, 500, 503, 504].includes(status(error))) continue;
        throw error;
      }
    }
    return false;
  } catch (error) {
    console.error("Brief: the trade card failed", error);
    await setState(w, "trade-cards", withFailure(cards, story.id)).catch(() => {});
    return false;
  }
}

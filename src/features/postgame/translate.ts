import "server-only";

import { teamName } from "@/i18n/names";
import { playerZhName } from "@/i18n/player-names";
import { siteZhNames } from "@/i18n/site-zh-names";
import { geminiClient } from "@/lib/gemini/client";
import type { LiveGame } from "@/lib/nba/types";
import { failureCode, tryModels, type Failure, type FailureCode } from "./models";
import { checkCount, chunkParagraphs, readNumbered } from "./paragraphs";
import { TRANSCRIBE_PROMPT, TRANSLATE_SYSTEM, translateMessage, type Names } from "./translate-prompt";

/** One chunk (a few paragraphs) may take this long on one model before the next takes over. */
const CHUNK_TRY_MS = 60_000;
const TRANSCRIBE_TRY_MS = 60_000;

/** What a translation streams to the page, one JSON object per line. */
export type TranslateEvent =
  | { type: "paragraphs"; en: string[] }
  /** Paragraph `n`'s translation so far (0-based, over the whole answer): it replaces what came before. */
  | { type: "text"; n: number; zh: string }
  /** Paragraphs from `from` up to `to` start over: another model is writing them. */
  | { type: "reset"; from: number; to: number }
  | { type: "done"; id?: string; model: string }
  /** `pendingId`: the answer is saved, to translate later in one tap. */
  | {
      type: "error";
      code: TranslateFailure | "not_configured" | "rate_limited";
      retryAt?: string;
      pendingId?: string;
    };

/** Why a translation or transcription stopped. */
export type TranslateFailure = FailureCode | "count_mismatch";

/** The game's players and teams with the site's Chinese names, for the translation to use. */
export function namesOf(game: LiveGame | undefined): Names {
  if (!game) return { players: [], teams: [] };
  const sides = [game.home, game.away];
  return {
    teams: sides.map((s) => ({ en: s.name, zh: teamName({ id: s.teamId, name: s.name }, "zh") })),
    players: sides.flatMap((s) =>
      s.players.flatMap((p) => {
        const zh = playerZhName(p.id);
        return zh ? [{ en: p.name, zh }] : [];
      }),
    ),
  };
}

/**
 * Translates the answer's paragraphs chunk by chunk, streaming each paragraph as it is written, and checks that
 * every chunk comes back with as many paragraphs as went in (else the next model writes it again). Resolves to
 * the Chinese paragraphs, or a failure. Never throws.
 */
export async function translateParagraphs(
  paragraphs: string[],
  names: Names,
  speaker: string | undefined,
  models: string[],
  emit: (event: TranslateEvent) => void,
  deadline: number,
): Promise<{ ok: true; zh: string[]; model: string } | { ok: false; code: TranslateFailure; retryAt?: string }> {
  const ai = geminiClient();
  if (!ai) return { ok: false, code: "api" };
  const out: string[] = [];
  let used = models[0];
  let offset = 0;
  for (const chunk of chunkParagraphs(paragraphs)) {
    const from = offset;
    let mismatch = false;
    let wrote = false;
    const tried = await tryModels<string[]>(
      models,
      async (model, signal) => {
        if (wrote) emit({ type: "reset", from, to: from + chunk.length });
        wrote = false;
        const stream = await ai.models.generateContentStream({
          model,
          contents: translateMessage(chunk, names, speaker),
          config: {
            systemInstruction: TRANSLATE_SYSTEM,
            temperature: 0.4,
            maxOutputTokens: 16_384,
            abortSignal: signal,
          },
        });
        let text = "";
        for await (const part of stream) {
          const delta = (part.candidates?.[0]?.content?.parts ?? [])
            .filter((p) => !p.thought && p.text)
            .map((p) => p.text)
            .join("");
          if (!delta) continue;
          text += delta;
          wrote = true;
          for (const p of readNumbered(text)) {
            if (p.n >= 1 && p.n <= chunk.length) emit({ type: "text", n: from + p.n - 1, zh: siteZhNames(p.text) });
          }
        }
        const zh = checkCount(text, chunk.length);
        if (!zh) {
          mismatch = true;
          return { unusable: `expected ${chunk.length} paragraphs, got ${readNumbered(text).length}` };
        }
        return { value: zh };
      },
      { perTryMs: CHUNK_TRY_MS, deadline },
    );
    if (!tried.ok) {
      if (mismatch && tried.failure.code === "api") return { ok: false, code: "count_mismatch" };
      return {
        ok: false,
        code: failureCode(tried.failure),
        ...(tried.failure.code === "provider_quota" && { retryAt: tried.failure.retryAt }),
      };
    }
    // Each paragraph as checked, in case the stream's last read ran ahead of the final text, with the site's
    // Chinese names for any the model left in English.
    const zh = tried.value.map((p) => siteZhNames(p));
    zh.forEach((p, i) => emit({ type: "text", n: from + i, zh: p }));
    out.push(...zh);
    used = tried.model;
    offset += chunk.length;
  }
  return { ok: true, zh: out, model: used };
}

/** A recording's English transcript, in paragraphs, keeping the fillers. */
export async function transcribe(
  audio: { data: Uint8Array; mimeType: string },
  models: string[],
): Promise<{ ok: true; text: string; model: string } | { ok: false; failure: Failure }> {
  // Gemini Transcribe is on v1beta only.
  const ai = geminiClient({ apiVersion: "v1beta" });
  if (!ai) return { ok: false, failure: { code: "api" } };
  const data = Buffer.from(audio.data).toString("base64");
  const tried = await tryModels<{ text: string; model: string }>(
    models,
    async (model, signal) => {
      const res = await ai.models.generateContent({
        model,
        contents: [
          { role: "user", parts: [{ inlineData: { data, mimeType: audio.mimeType } }, { text: TRANSCRIBE_PROMPT }] },
        ],
        config: { abortSignal: signal },
      });
      // The text parts (Gemini Transcribe adds others, with the audio's timing, that aren't needed here).
      const text = (res.candidates?.[0]?.content?.parts ?? [])
        .filter((p) => !p.thought)
        .flatMap((p) => p.text ?? [])
        .join("")
        .trim();
      return text ? { value: { text, model: res.modelVersion ?? model } } : { unusable: "no transcript" };
    },
    { perTryMs: TRANSCRIBE_TRY_MS, deadline: Date.now() + 2 * TRANSCRIBE_TRY_MS },
  );
  if (!tried.ok) return tried;
  return { ok: true, text: tried.value.text, model: tried.value.model };
}

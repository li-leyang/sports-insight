import "server-only";

import { geminiClient, ThinkingLevel } from "@/lib/gemini/client";
import type { LiveGame } from "@/lib/nba/types";
import type { SetCheckpoint } from "./checkpoints";
import { buildGrounding, periodName, type StampedNote } from "./grounding";
import type { InterviewStyle } from "./inputs";
import { tryModels, type Failure } from "./models";
import { buildUserMessage, systemPrompt } from "./prompt";
import { ANSWER_JSON_SCHEMA, checkAnswer, type DraftSet } from "./schema";
import { finishRun, refundRun, saveSets, type Client } from "./store";

/** A team's sets are wanted in under 10 seconds; one model may take this long before the next takes over. */
const PER_TRY_MS = 12_000;
/** The whole run, both models, within the route's minute. */
const RUN_BUDGET_MS = 40_000;

export interface QuestionRun {
  supabase: Client;
  run: { id: string; sessionId: string; teamId: string; checkpoint: SetCheckpoint; trigger: string };
  game: LiveGame;
  /** Players to write for: the team's shortlist, or the one PR confirmed. */
  playerIds: string[];
  /** Set when PR just confirmed this player: the set is refreshed for him. */
  confirmed?: string;
  notes: StampedNote[];
  style: InterviewStyle;
  models: string[];
}

export type QuestionOutcome =
  | { ok: true; sets: DraftSet[]; model: string; latencyMs: number }
  | { ok: false; failure: Failure | { code: "not_configured" } };

/** In words, where the game is, for the task line: "End of Q3", "Q4 4:58 left", "Final". */
function momentOf(game: LiveGame, checkpoint: SetCheckpoint, trigger: string): string {
  const where =
    game.state === "post"
      ? "the final buzzer: the game is over"
      : game.betweenPeriods
        ? `the end of ${periodName(game.period ?? 1)}`
        : `${periodName(game.period ?? 1)} with ${game.clock ?? "?"} left`;
  if (trigger === "confirm") return `${where} (PR just confirmed the player)`;
  if (checkpoint === "manual") return `${where} (the reporter asked for fresh questions)`;
  return where;
}

/**
 * Writes one team's question sets at one moment: a set per player asked for and the team fallback, in one model
 * call, checked and saved. Ends the run either way; a run the shared free quota turned away is given back.
 * Never throws.
 */
export async function runQuestions(options: QuestionRun): Promise<QuestionOutcome> {
  const { supabase, run, game, playerIds, confirmed, notes, style, models } = options;
  const started = Date.now();
  const ai = geminiClient();
  if (!ai || !models.length) {
    await finishRun(supabase, run.id, { status: "failed", error: "not_configured", latencyMs: 0 });
    return { ok: false, failure: { code: "not_configured" } };
  }
  try {
    const grounding = buildGrounding({ game, teamId: run.teamId, playerIds, notes });
    const name = (id: string) => [game.home, game.away].flatMap((s) => s.players).find((p) => p.id === id)?.name ?? id;
    const user = buildUserMessage({
      style,
      grounding: grounding.text,
      moment: momentOf(game, run.checkpoint, run.trigger),
      ...(confirmed && grounding.playerIds.includes(confirmed)
        ? { confirmed: { playerId: confirmed, name: name(confirmed) } }
        : {}),
    });
    const system = systemPrompt();
    const tried = await tryModels<{ sets: DraftSet[]; model: string }>(
      models,
      async (model, signal) => {
        const res = await ai.models.generateContent({
          model,
          contents: user,
          config: {
            systemInstruction: system,
            responseMimeType: "application/json",
            responseJsonSchema: ANSWER_JSON_SCHEMA,
            temperature: 0.8,
            maxOutputTokens: 8192,
            // Fast at the buzzer: the data and the rules do the work, not long thinking.
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            abortSignal: signal,
          },
        });
        const checked = checkAnswer(res.text ?? "", grounding.playerIds, grounding.known);
        if (!checked.ok) return { unusable: checked.error };
        // A set missing for a player: the next model may write them all; the last one's answer is kept anyway.
        if (checked.missing.length && model !== models.at(-1)) return { unusable: `no set for ${checked.missing}` };
        return { value: { sets: checked.sets, model: res.modelVersion ?? model } };
      },
      { perTryMs: PER_TRY_MS, deadline: started + RUN_BUDGET_MS },
    );
    const latencyMs = Date.now() - started;
    if (!tried.ok) {
      if (tried.failure.code === "provider_quota" || tried.failure.code === "provider_busy") {
        await refundRun(supabase, run.id);
      }
      await finishRun(supabase, run.id, { status: "failed", error: tried.failure.code, latencyMs });
      return { ok: false, failure: tried.failure };
    }
    await saveSets(supabase, run, tried.value.sets, grounding.snapshot, tried.value.model);
    await finishRun(supabase, run.id, { status: "done", model: tried.value.model, latencyMs });
    console.log(`Post-game sets for ${run.teamId} at ${run.checkpoint}: ${tried.value.model}, ${latencyMs} ms`);
    return { ok: true, sets: tried.value.sets, model: tried.value.model, latencyMs };
  } catch (error) {
    console.error(`Post-game run ${run.id} failed`, error);
    await finishRun(supabase, run.id, { status: "failed", error: "api", latencyMs: Date.now() - started });
    return { ok: false, failure: { code: "api" } };
  }
}

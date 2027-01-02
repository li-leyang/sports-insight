import "server-only";

import { geminiClient, ThinkingLevel } from "@/lib/gemini/client";
import type { LiveGame } from "@/lib/nba/types";
import type { SetCheckpoint } from "./checkpoints";
import { buildGrounding, periodName, type StampedNote } from "./grounding";
import type { InterviewStyle } from "./inputs";
import { failureCode, tryModels, type Failure } from "./models";
import { buildUserMessage, systemPrompt } from "./prompt";
import { ANSWER_JSON_SCHEMA, checkAnswer, type DraftSet } from "./schema";
import { finishRun, refundRun, saveSets, type Client } from "./store";
import { namesOf } from "./translate";
import { settleTeamVoice } from "./voice";

/**
 * The sets for both teams are wanted in about 10 seconds; one model may take this long before the next takes
 * over.
 */
const PER_TRY_MS = 20_000;
/** The whole run, both models, within the route's minute. */
const RUN_BUDGET_MS = 40_000;

export interface QuestionRun {
  supabase: Client;
  run: { id: string; sessionId: string; checkpoint: SetCheckpoint; trigger: string };
  game: LiveGame;
  /** Players to write for, on either team: her ticked players (or those to refresh). */
  playerIds: string[];
  /** Teams to write the team questions for, the interviewed one first. */
  teamIds: string[];
  /** The players PR assigned, among them. */
  confirmed: string[];
  notes: StampedNote[];
  style: InterviewStyle;
  models: string[];
}

export type QuestionOutcome =
  | { ok: true; sets: DraftSet[]; model: string; latencyMs: number }
  | { ok: false; failure: Failure | { code: "not_configured" } };

/** In words, where the game is, for the task line: "End of Q3", "Q4 4:58 left", "Final". */
function momentOf(game: LiveGame, checkpoint: SetCheckpoint): string {
  const where =
    game.state === "post"
      ? "the final buzzer: the game is over"
      : game.betweenPeriods
        ? `the end of ${periodName(game.period ?? 1)}`
        : `${periodName(game.period ?? 1)} with ${game.clock ?? "?"} left`;
  if (checkpoint === "manual") return `${where} (the reporter asked for fresh questions)`;
  return where;
}

/**
 * Writes the question sets at one moment: a set per player asked for (either team) and each team's own, in one
 * model call (keyed by player and team), checked and saved as a set each. Ends the run either way; a run the shared free quota turned away is given back.
 * Never throws.
 */
export async function runQuestions(options: QuestionRun): Promise<QuestionOutcome> {
  const { supabase, run, game, playerIds, teamIds, confirmed, notes, style, models } = options;
  const started = Date.now();
  const ai = geminiClient();
  if (!ai || !models.length) {
    await finishRun(supabase, run.id, { status: "failed", error: "not_configured", latencyMs: 0 });
    return { ok: false, failure: { code: "not_configured" } };
  }
  try {
    const zh = namesOf(game);
    const chineseNames = [...zh.teams, ...zh.players];
    const grounding = buildGrounding({ game, teamIds, playerIds, notes, chineseNames });
    const askedIds = grounding.players.map((p) => p.id);
    const name = (id: string) => [game.home, game.away].flatMap((s) => s.players).find((p) => p.id === id)?.name ?? id;
    const user = buildUserMessage({
      style,
      grounding: grounding.text,
      moment: momentOf(game, run.checkpoint),
      confirmed: confirmed.filter((id) => askedIds.includes(id)).map((id) => ({ playerId: id, name: name(id) })),
    });
    const system = systemPrompt();
    const generate = (model: string, contents: string, signal: AbortSignal) =>
      ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: system,
          responseMimeType: "application/json",
          responseJsonSchema: ANSWER_JSON_SCHEMA,
          temperature: 0.8,
          maxOutputTokens: 16_384,
          // Fast at the buzzer: the data and the rules do the work, not long thinking.
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          abortSignal: signal,
        },
      });
    const tried = await tryModels<{ sets: DraftSet[]; model: string }>(
      models,
      async (model, signal) => {
        const res = await generate(model, user, signal);
        const checked = checkAnswer(res.text ?? "", grounding, grounding.known);
        if (!checked.ok) return { unusable: checked.error };
        // A set missing: the next model may write them all; the last one's answer is kept anyway.
        if (checked.missing.length && model !== models.at(-1)) return { unusable: `no set for ${checked.missing}` };
        return { value: { sets: checked.sets, model: res.modelVersion ?? model } };
      },
      { perTryMs: PER_TRY_MS, deadline: started + RUN_BUDGET_MS },
    );
    if (!tried.ok) {
      if (tried.failure.code === "provider_quota" || tried.failure.code === "provider_busy") {
        await refundRun(supabase, run.id);
      }
      const latencyMs = Date.now() - started;
      await finishRun(supabase, run.id, { status: "failed", error: failureCode(tried.failure), latencyMs });
      return { ok: false, failure: tried.failure };
    }
    // A question in the team's voice ("our home floor"): its set is asked for once more, by the model that
    // answered, then what is still in the team's voice is dropped.
    const abbreviation = (id: string) => grounding.teams.find((t) => t.id === id)?.abbreviation ?? id;
    const voice = await settleTeamVoice({
      sets: tried.value.sets,
      asked: grounding,
      known: grounding.known,
      label: (s) => (s.playerId ? `${name(s.playerId)} (id ${s.playerId})` : `the ${abbreviation(s.teamId)} team set`),
      ask: async (note) => {
        const left = started + RUN_BUDGET_MS - Date.now();
        if (left <= 1000) return undefined;
        const res = await generate(tried.model, `${user}\n${note}`, AbortSignal.timeout(Math.min(PER_TRY_MS, left)));
        return res.text ?? undefined;
      },
    });
    if (voice.retried.length) {
      console.log(
        `Post-game sets in the team's voice, asked again: ${voice.retried.join(", ")}; dropped ${voice.dropped}`,
      );
    }
    const sets = voice.sets;
    const latencyMs = Date.now() - started;
    await saveSets(supabase, run, sets, grounding.snapshot, tried.value.model);
    await finishRun(supabase, run.id, { status: "done", model: tried.value.model, latencyMs });
    console.log(`Post-game sets (${sets.length}) at ${run.checkpoint}: ${tried.value.model}, ${latencyMs} ms`);
    return { ok: true, sets, model: tried.value.model, latencyMs };
  } catch (error) {
    console.error(`Post-game run ${run.id} failed`, error);
    await finishRun(supabase, run.id, { status: "failed", error: "api", latencyMs: Date.now() - started });
    return { ok: false, failure: { code: "api" } };
  }
}

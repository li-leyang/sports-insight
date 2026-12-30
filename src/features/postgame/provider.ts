/**
 * The models the post-game tools use, all on the Gemini API (its free tier by default). The one place that names
 * them; each can be overridden, so a newer model is a setting, not a code change. Pure (it reads the environment
 * it is given), unit tested in tests/unit/postgame-provider.test.ts.
 *
 * - Questions are wanted at the buzzer: the fastest model writes them (Gemini 3.5 Flash-Lite, about 5 seconds for
 *   a team's sets), and another, with its own free quota, takes over when it is busy or out of quota.
 *   `POSTGAME_GEMINI_MODEL`, `POSTGAME_GEMINI_FALLBACK_MODEL`.
 * - Translations are read on air and in recaps, so the strongest free model writes them (Gemini Helium), with
 *   Flash-Lite as the fallback. `POSTGAME_TRANSLATE_MODEL`, `POSTGAME_TRANSLATE_FALLBACK_MODEL`.
 * - Recordings are transcribed by Gemini Transcribe, with Flash-Lite (which also hears audio) as the fallback.
 *   `POSTGAME_TRANSCRIBE_MODEL`, `POSTGAME_TRANSCRIBE_FALLBACK_MODEL`.
 * A fallback set to "none" means none.
 */

export const POSTGAME_DEFAULTS = {
  questions: ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"],
  translate: ["gemini-helium", "gemini-3.5-flash-lite"],
  transcribe: ["gemini-transcribe-1", "gemini-3.5-flash-lite"],
} as const;

export type PostgameTask = keyof typeof POSTGAME_DEFAULTS;

const SETTINGS: Record<PostgameTask, [string, string]> = {
  questions: ["POSTGAME_GEMINI_MODEL", "POSTGAME_GEMINI_FALLBACK_MODEL"],
  translate: ["POSTGAME_TRANSLATE_MODEL", "POSTGAME_TRANSLATE_FALLBACK_MODEL"],
  transcribe: ["POSTGAME_TRANSCRIBE_MODEL", "POSTGAME_TRANSCRIBE_FALLBACK_MODEL"],
};

type Env = Partial<Record<string, string | undefined>>;

/** The models to try for a task, in order; empty when no Gemini key is set. */
export function postgameModels(task: PostgameTask, env: Env): string[] {
  if (!env.GEMINI_API_KEY) return [];
  const [primaryName, fallbackName] = SETTINGS[task];
  const primary = env[primaryName]?.trim() || POSTGAME_DEFAULTS[task][0];
  const fallback = env[fallbackName]?.trim() || POSTGAME_DEFAULTS[task][1];
  return [primary, ...(fallback !== "none" && fallback !== primary ? [fallback] : [])];
}

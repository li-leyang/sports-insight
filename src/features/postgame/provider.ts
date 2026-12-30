/**
 * The models the post-game tools use, all on the Gemini API (its free tier by default). The one place that names
 * them; each can be overridden, so a newer model is a setting, not a code change. Pure (it reads the environment
 * it is given), unit tested in tests/unit/postgame-provider.test.ts.
 *
 * The free tier's quota is per model, so each task has a chain: when one model is busy or out of quota, the next
 * takes over.
 * - Questions are wanted at the buzzer: the fastest model writes them (Gemini 3.5 Flash-Lite, about 6 to 8
 *   seconds for both teams' sets), then Gemini 3.1 Flash-Lite. (No third: the other free models are much slower,
 *   or not offered to new keys.) `POSTGAME_GEMINI_MODEL`, `POSTGAME_GEMINI_FALLBACK_MODEL`.
 * - Translations are read on air and in recaps, so the strongest free model writes them (Gemini Helium), then
 *   3.5 Flash-Lite, then 3.1 Flash-Lite. `POSTGAME_TRANSLATE_MODEL`, `POSTGAME_TRANSLATE_FALLBACK_MODEL`.
 * - Recordings are transcribed by Gemini Transcribe, then 3.5 Flash-Lite and 3.1 Flash-Lite (which also hear
 *   audio). `POSTGAME_TRANSCRIBE_MODEL`, `POSTGAME_TRANSCRIBE_FALLBACK_MODEL`.
 * A fallback setting is a comma-separated list, tried in order; "none" means none.
 */

export const POSTGAME_DEFAULTS = {
  questions: ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"],
  translate: ["gemini-helium", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"],
  transcribe: ["gemini-transcribe-1", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"],
} as const;

export type PostgameTask = keyof typeof POSTGAME_DEFAULTS;

const SETTINGS: Record<PostgameTask, [string, string]> = {
  questions: ["POSTGAME_GEMINI_MODEL", "POSTGAME_GEMINI_FALLBACK_MODEL"],
  translate: ["POSTGAME_TRANSLATE_MODEL", "POSTGAME_TRANSLATE_FALLBACK_MODEL"],
  transcribe: ["POSTGAME_TRANSCRIBE_MODEL", "POSTGAME_TRANSCRIBE_FALLBACK_MODEL"],
};

type Env = Partial<Record<string, string | undefined>>;

/** The models to try for a task, in order, each once; empty when no Gemini key is set. */
export function postgameModels(task: PostgameTask, env: Env): string[] {
  if (!env.GEMINI_API_KEY) return [];
  const [primaryName, fallbackName] = SETTINGS[task];
  const [defaultPrimary, ...defaultFallbacks] = POSTGAME_DEFAULTS[task];
  const primary = env[primaryName]?.trim() || defaultPrimary;
  const setting = env[fallbackName]?.trim();
  const fallbacks = !setting
    ? defaultFallbacks
    : setting === "none"
      ? []
      : setting
          .split(",")
          .map((m) => m.trim())
          .filter(Boolean);
  return [...new Set([primary, ...fallbacks])];
}

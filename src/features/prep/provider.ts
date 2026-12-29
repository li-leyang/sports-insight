/**
 * Which model writes a pregame prep: the one place that names the providers and their models.
 * Pure (it reads the environment it is given), so the choice is unit tested in tests/unit/prep-provider.test.ts.
 *
 * Gemini, on the Gemini API's free tier, is the default; Claude is used when it is the only key set, or when
 * `PREP_MODEL_PROVIDER=claude` and both are. Each model id can be overridden, so a newer model is a setting,
 * not a code change.
 */

export const PROVIDERS = ["gemini", "claude"] as const;
export type Provider = (typeof PROVIDERS)[number];

/**
 * The defaults. Gemini Helium is the strongest model on the free tier (writing and reasoning), and Gemini
 * 3.5 Flash-Lite, also free, takes over when Helium is busy or out of free quota: the free limits are per
 * model, so the second has its own. Override with `PREP_GEMINI_MODEL` and `PREP_GEMINI_FALLBACK_MODEL`
 * ("none" for none) and `PREP_CLAUDE_MODEL`.
 */
export const DEFAULT_MODELS = {
  gemini: "gemini-helium",
  geminiFallback: "gemini-3.5-flash-lite",
  claude: "claude-opus-5-5",
} as const;

export interface ModelChoice {
  provider: Provider;
  /** The models to try in order: the first is the preferred one, the rest take over when it is unavailable. */
  models: string[];
}

type Env = Partial<Record<string, string | undefined>>;

const model = (value: string | undefined, fallback: string) => value?.trim() || fallback;

/** The provider and models this server writes preps with, or undefined when no key is set. */
export function chooseModel(env: Env): ModelChoice | undefined {
  const has: Record<Provider, boolean> = {
    gemini: Boolean(env.GEMINI_API_KEY),
    claude: Boolean(env.ANTHROPIC_API_KEY),
  };
  const wanted = env.PREP_MODEL_PROVIDER?.trim().toLowerCase();
  const preferred: Provider = wanted === "claude" ? "claude" : "gemini";
  const provider = has[preferred] ? preferred : PROVIDERS.find((p) => has[p]);
  if (!provider) return undefined;
  if (provider === "claude") return { provider, models: [model(env.PREP_CLAUDE_MODEL, DEFAULT_MODELS.claude)] };
  const setFallback = model(env.PREP_GEMINI_FALLBACK_MODEL, DEFAULT_MODELS.geminiFallback);
  const fallback = setFallback === "none" ? "" : setFallback;
  const primary = model(env.PREP_GEMINI_MODEL, DEFAULT_MODELS.gemini);
  return { provider, models: [primary, ...(fallback && fallback !== primary ? [fallback] : [])] };
}

const NAMES: Record<string, string> = {
  "gemini-helium": "Gemini Helium",
  "claude-opus-5-5": "Claude Opus 5.5",
};

/**
 * A model id as people read it: "gemini-3.5-flash-lite" -> "Gemini 3.5 Flash-Lite", "claude-opus-5-5" -> "Claude
 * Opus 5.5". Unknown ids are shown as they are.
 */
export function modelName(id: string): string {
  if (NAMES[id]) return NAMES[id];
  const gemini = id.match(/^gemini-(.+)$/);
  if (gemini) {
    const words = gemini[1]
      .replace(/flash-lite/g, "flash_lite")
      .split("-")
      .map((w) => (w === "flash_lite" ? "Flash-Lite" : /^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w));
    return `Gemini ${words.join(" ")}`;
  }
  const claude = id.match(/^claude-([a-z]+)-(\d+)(?:-(\d))?$/);
  if (claude)
    return `Claude ${claude[1][0].toUpperCase()}${claude[1].slice(1)} ${claude[2]}${claude[3] ? `.${claude[3]}` : ""}`;
  return id;
}

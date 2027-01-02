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

/**
 * The web check's models (src/features/prep/verify), on the Gemini API whichever provider wrote the prep:
 * - `check`: lists the prep's claims and holds them against the site's data, without the web. The fastest free
 *   models, in order (`PREP_CHECK_MODELS`, comma-separated).
 * - `search`: checks the rest with Grounding with Google Search. On the free tier only the Live models may
 *   search (Gemini Live 1: 20 grounded requests a day); on a paid project any model can (`PREP_SEARCH_MODEL`,
 *   "none" to check against the site's data only).
 */
export const CHECK_DEFAULTS = {
  check: ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"],
  search: "gemini-live-1",
} as const;

export interface CheckModels {
  check: string[];
  /** Undefined when the Google Search step is off. */
  search?: string;
}

/** The web check's models, or undefined without a Gemini key. */
export function checkModels(env: Env): CheckModels | undefined {
  if (!env.GEMINI_API_KEY) return undefined;
  const list = env.PREP_CHECK_MODELS?.split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  const search = model(env.PREP_SEARCH_MODEL, CHECK_DEFAULTS.search);
  return {
    check: [...new Set(list?.length ? list : CHECK_DEFAULTS.check)],
    search: search === "none" ? undefined : search,
  };
}

export { modelName } from "@/lib/ai/model-name";

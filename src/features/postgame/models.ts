import "server-only";

import { ApiError } from "@/lib/gemini/client";
import { retryAt } from "@/lib/gemini/quota";

/**
 * Trying the models of a task in order (provider.ts): the free tier is per model, so when one is busy or out of
 * quota, or too slow for its time, the next takes over. Each try gets its own time limit and the whole its
 * deadline.
 */

export type Failure = { code: "provider_quota"; retryAt: string } | { code: "provider_busy" } | { code: "api" };

export type Tried<T> = { ok: true; value: T; model: string } | { ok: false; failure: Failure };

/** What one try did: answered (maybe with something unusable, so the next model gets a go), or failed. */
export type TryResult<T> = { value: T } | { unusable: string };

export async function tryModels<T>(
  models: string[],
  attempt: (model: string, signal: AbortSignal) => Promise<TryResult<T>>,
  { perTryMs, deadline, now = Date.now }: { perTryMs: number; deadline: number; now?: () => number },
): Promise<Tried<T>> {
  let quota: string | undefined;
  let busy = false;
  // A model answered, if unusably: the provider didn't turn the run away.
  let answered = false;
  for (const model of models) {
    const left = deadline - now();
    if (left <= 1000) break;
    const signal = AbortSignal.timeout(Math.min(perTryMs, left));
    try {
      const result = await attempt(model, signal);
      if ("value" in result) return { ok: true, value: result.value, model };
      answered = true;
      console.error(`Gemini ${model} answered something unusable: ${result.unusable}`);
    } catch (error) {
      if (signal.aborted) {
        console.error(`Gemini ${model} took too long`);
        busy = true;
        continue;
      }
      if (error instanceof ApiError) {
        if (error.status === 429) {
          const at = retryAt(error.message, now());
          quota = !quota || at < quota ? at : quota;
          continue;
        }
        if ([404, 500, 503, 504].includes(error.status)) {
          console.error(`Gemini ${model} unavailable (${error.status})`);
          busy = true;
          continue;
        }
      }
      answered = true;
      console.error(`Gemini ${model} request failed`, error);
    }
  }
  if (answered) return { ok: false, failure: { code: "api" } };
  if (quota) return { ok: false, failure: { code: "provider_quota", retryAt: quota } };
  return { ok: false, failure: { code: busy ? "provider_busy" : "api" } };
}

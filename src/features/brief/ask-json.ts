/**
 * One JSON request to Gemini's free tier for the news job (translate-job.ts, digest-job.ts): the first model that
 * answers, the next one when it is busy or out of its own quota.
 */
import "server-only";

import { geminiClient, ThinkingLevel } from "@/lib/gemini/client";
import { retryAt } from "@/lib/gemini/quota";

/** Most a request may take on one model, so the news run stays well inside its time. */
const TIMEOUT_MS = 40_000;

const status = (error: unknown) =>
  typeof error === "object" && error && "status" in error ? Number((error as { status: unknown }).status) : 0;

export type Gemini = NonNullable<ReturnType<typeof geminiClient>>;

/**
 * The answer's JSON (undefined when it isn't JSON) and the model that wrote it; or when the quota comes back
 * (every model out of it); or busy (try again next run).
 */
export async function askJson(
  ai: Gemini,
  { models, system, prompt, schema }: { models: readonly string[]; system: string; prompt: string; schema: object },
): Promise<{ raw: unknown; model: string } | { retryAt: string } | { busy: true }> {
  let quota: string | undefined;
  for (const model of models) {
    try {
      const res = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          systemInstruction: system,
          responseMimeType: "application/json",
          responseJsonSchema: schema,
          temperature: 0.2,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          maxOutputTokens: 8_192,
          abortSignal: AbortSignal.timeout(TIMEOUT_MS),
        },
      });
      const text = res.text;
      const used = res.modelVersion ?? model;
      try {
        return { raw: text ? JSON.parse(text) : undefined, model: used };
      } catch {
        return { raw: undefined, model: used };
      }
    } catch (error) {
      // Out of quota or busy: the fallback model (its own quota), else the next run.
      const code = status(error);
      quota = code === 429 ? retryAt(error instanceof Error ? error.message : String(error), Date.now()) : undefined;
      if ([429, 500, 503, 504].includes(code) || (error instanceof Error && error.name === "TimeoutError")) continue;
      throw error;
    }
  }
  return quota ? { retryAt: quota } : { busy: true };
}

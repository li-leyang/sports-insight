/**
 * Writes a prep with Gemini, streaming, with Grounding with Google Search when the project's tier offers it.
 *
 * The free tier is shared by everyone using the site and is per model: when a model is busy or out of free
 * quota, the next one in the list takes over. Google Search grounding isn't part of the free tier for current
 * models, so when a search run is refused for quota the same model writes without the web (from the site's
 * data and her notes only), and the page says so.
 */
import { ApiError, FinishReason, type GoogleGenAI } from "@/lib/gemini/client";
import type { WriteOutcome, WriteRequest, WriteResult } from "./types";

/** After a search run is refused for quota, runs skip straight to writing without search for this long. */
const SEARCH_RETRY_MS = 30 * 60_000;
/** How long resolving one of Google's redirect links to the page it leads to may take. */
const RESOLVE_TIMEOUT_MS = 4_000;

/** Shared by the runs on one server instance: whether Google Search is worth asking for. */
export const searchState = { unavailableUntil: 0 };

type Attempt =
  | { kind: "result"; result: WriteResult }
  | { kind: "quota"; retryAt: string }
  /** Busy, or the model isn't offered: the next one may be. */
  | { kind: "unavailable" };

const REFUSED: string[] = [
  FinishReason.SAFETY,
  FinishReason.RECITATION,
  FinishReason.BLOCKLIST,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.SPII,
];

export async function writeWithGemini(
  ai: GoogleGenAI,
  { prompt, models, signal, sink }: WriteRequest,
  now: () => number = Date.now,
): Promise<WriteResult> {
  let quotaRetry: string | undefined;

  for (const model of models) {
    const searchFirst = now() >= searchState.unavailableUntil;
    for (const webSearch of searchFirst ? [true, false] : [false]) {
      const attempt = await write(model, webSearch, searchFirst && !webSearch);
      if (attempt.kind === "result") return attempt.result;
      if (attempt.kind === "unavailable") break;
      // Out of quota: without search on the same model (when search was asked for), else the next model.
      if (!webSearch) {
        quotaRetry = !quotaRetry || attempt.retryAt < quotaRetry ? attempt.retryAt : quotaRetry;
      }
    }
    if (signal.aborted) break;
  }
  const outcome: WriteOutcome = quotaRetry
    ? { status: "failed", code: "provider_quota", retryAt: quotaRetry }
    : { status: "failed", code: "provider_busy" };
  return { outcome, model: models[0], webSearch: false };

  async function write(model: string, webSearch: boolean, searchWasRefused: boolean): Promise<Attempt> {
    const { system, user } = prompt(webSearch ? "google" : "none");
    let name = model;
    let wrote = false;
    let started = false;
    let finish: string | undefined;
    let blocked = false;
    let usage: Record<string, number> | undefined;
    const queries = new Set<string>();
    // Pages the answer drew on, in the order the text first cites them.
    const pages = new Map<string, string | undefined>();
    const cited: string[] = [];
    const result = (outcome: WriteOutcome): Attempt => ({
      kind: "result",
      result: { outcome, model: name, webSearch, usage },
    });

    try {
      const stream = await ai.models.generateContentStream({
        model,
        contents: user,
        config: {
          systemInstruction: system,
          ...(webSearch ? { tools: [{ googleSearch: {} }] } : {}),
          maxOutputTokens: 65_536,
          abortSignal: signal,
        },
      });
      for await (const chunk of stream) {
        if (!started) {
          started = true;
          // Writing without search works where searching didn't: skip search for a while.
          if (searchWasRefused) searchState.unavailableUntil = now() + SEARCH_RETRY_MS;
          sink.model(model, webSearch);
        }
        if (chunk.modelVersion) name = chunk.modelVersion;
        if (chunk.usageMetadata) usage = numbers(chunk.usageMetadata);
        if (chunk.promptFeedback?.blockReason) blocked = true;
        const candidate = chunk.candidates?.[0];
        if (!candidate) continue;
        for (const part of candidate.content?.parts ?? []) {
          if (part.thought || !part.text) continue;
          wrote = true;
          sink.text(part.text);
        }
        const grounding = candidate.groundingMetadata;
        for (const query of grounding?.webSearchQueries ?? []) {
          if (!queries.has(query)) {
            queries.add(query);
            sink.search(query);
          }
        }
        const chunks = grounding?.groundingChunks ?? [];
        chunks.forEach((c) => {
          if (c.web?.uri && !pages.has(c.web.uri)) pages.set(c.web.uri, c.web.title ?? c.web.domain);
        });
        for (const support of grounding?.groundingSupports ?? []) {
          for (const i of support.groundingChunkIndices ?? []) {
            const uri = chunks[i]?.web?.uri;
            if (uri && !cited.includes(uri)) cited.push(uri);
          }
        }
        if (candidate.finishReason) finish = candidate.finishReason;
      }
    } catch (error) {
      if (signal.aborted) return result({ status: "partial", reason: "time" });
      if (!wrote && error instanceof ApiError) {
        if (error.status === 429) return { kind: "quota", retryAt: retryAt(error.message, now()) };
        if ([404, 500, 503, 504].includes(error.status)) {
          console.error(`Gemini ${model} unavailable (${error.status})`);
          return { kind: "unavailable" };
        }
      }
      console.error(`Gemini ${model} request failed`, error);
      return result(wrote ? { status: "partial", reason: "api" } : { status: "failed", code: "api" });
    }

    await addSources(pages, cited, sink);
    if (blocked || (finish && REFUSED.includes(finish))) {
      return result(wrote ? { status: "partial", reason: "refused" } : { status: "failed", code: "refused" });
    }
    if (finish === FinishReason.MAX_TOKENS) return result({ status: "partial", reason: "length" });
    return result(wrote ? { status: "done" } : { status: "failed", code: "api" });
  }
}

/**
 * The pages behind the grounding, as sources: the ones the text cites first, in order, then the rest of what
 * the search turned up. Google's links are redirects; each is followed once to the page it leads to, so the
 * source shows (and the text can be checked against) the real address.
 */
async function addSources(pages: Map<string, string | undefined>, cited: string[], sink: WriteRequest["sink"]) {
  const order = [...cited, ...[...pages.keys()].filter((u) => !cited.includes(u))];
  const resolved = await Promise.all(order.map(resolveRedirect));
  order.forEach((uri, i) => {
    sink.known(resolved[i]);
    sink.source(resolved[i], pages.get(uri));
  });
}

export async function resolveRedirect(uri: string): Promise<string> {
  if (!uri.includes("/grounding-api-redirect/")) return uri;
  try {
    const response = await fetch(uri, { redirect: "manual", signal: AbortSignal.timeout(RESOLVE_TIMEOUT_MS) });
    void response.body?.cancel();
    const location = response.headers.get("location");
    return location && /^https?:\/\//.test(location) ? location : uri;
  } catch {
    return uri;
  }
}

function numbers(value: object): Record<string, number> {
  return Object.fromEntries(Object.entries(value).filter((e): e is [string, number] => typeof e[1] === "number"));
}

/**
 * When a quota error says to come back: its retry delay, or for a daily quota midnight Pacific time (when the
 * Gemini API resets them), else in a minute.
 */
export function retryAt(message: string, now: number): string {
  let details: { "@type"?: string; retryDelay?: string; violations?: { quotaId?: string }[] }[] = [];
  try {
    details = JSON.parse(message.slice(message.indexOf("{"))).error?.details ?? [];
  } catch {
    // Not the API's JSON: use the default.
  }
  const daily = details.some((d) => d.violations?.some((v) => /PerDay/i.test(v.quotaId ?? "")));
  if (daily) return nextPacificMidnight(now).toISOString();
  const delay = details.find((d) => d.retryDelay)?.retryDelay?.match(/^([\d.]+)s$/)?.[1];
  return new Date(now + (delay ? Math.ceil(Number(delay)) * 1000 : 60_000)).toISOString();
}

/** The next midnight in Los Angeles. */
export function nextPacificMidnight(now: number): Date {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      hourCycle: "h23",
    })
      .formatToParts(new Date(now))
      .map((p) => [p.type, Number(p.value)]),
  );
  const elapsed = ((parts.hour * 60 + parts.minute) * 60 + parts.second) * 1000 + (now % 1000);
  return new Date(now - elapsed + 24 * 3_600_000);
}

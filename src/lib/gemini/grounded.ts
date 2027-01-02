/**
 * One question to Gemini with Grounding with Google Search, in whichever form the model takes it.
 *
 * - Live models (`gemini-live-1` and the like) answer over the Live API (a WebSocket): on the free tier they are
 *   the only current models that may search Google. They answer in speech only, so the text is the transcript
 *   of what the model says (`outputAudioTranscription`), and their grounding has the queries and Google's Search
 *   Suggestions but no page links.
 * - Any other model answers a plain `generateContent` request, with the pages it drew on (`groundingChunks`)
 *   and which parts of the text each supports (`groundingSupports`). On the free tier current models refuse
 *   Google Search; on a paid project they take it.
 *
 * Never retries: a refused or failed call is reported, and the caller writes without the web.
 */
import "server-only";

import { Modality, type GoogleGenAI, type GroundingMetadata, type LiveServerMessage } from "@google/genai";

interface GroundedPage {
  uri: string;
  title?: string;
}

interface GroundedSupport {
  /** The supported text, as the API quotes it. */
  text?: string;
  /** Where it is in the answer, in UTF-8 bytes (the API's measure). */
  startByte?: number;
  endByte?: number;
  /** Indexes into `pages`. */
  pages: number[];
}

export interface GroundedAnswer {
  text: string;
  /** The model's own name for itself when it says, else the one asked for. */
  model: string;
  /** The Google searches it ran. */
  queries: string[];
  /** Google's Search Suggestions, HTML to show as given (the Gemini API terms require it with the answer). */
  suggestionsHtml?: string;
  pages: GroundedPage[];
  supports: GroundedSupport[];
  usage?: Record<string, number>;
}

/** Why a grounded call gave no answer: out of quota (the free tier's or the day's), busy, or anything else. */
export class GroundedError extends Error {
  constructor(
    readonly kind: "quota" | "unavailable" | "failed",
    message: string,
  ) {
    super(message);
    this.name = "GroundedError";
  }
}

export const isLiveModel = (model: string) => /(^|-)live(-|$)/.test(model);

export async function askWithGoogleSearch(
  ai: GoogleGenAI,
  { model, system, prompt, signal }: { model: string; system: string; prompt: string; signal: AbortSignal },
): Promise<GroundedAnswer> {
  return isLiveModel(model)
    ? askLive(ai, model, system, prompt, signal)
    : askStandard(ai, model, system, prompt, signal);
}

async function askStandard(
  ai: GoogleGenAI,
  model: string,
  system: string,
  prompt: string,
  signal: AbortSignal,
): Promise<GroundedAnswer> {
  try {
    const res = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { systemInstruction: system, tools: [{ googleSearch: {} }], temperature: 0.2, abortSignal: signal },
    });
    const text = (res.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought && p.text)
      .map((p) => p.text)
      .join("");
    return {
      text,
      model: res.modelVersion ?? model,
      ...grounding([res.candidates?.[0]?.groundingMetadata]),
      usage: res.usageMetadata ? numbers(res.usageMetadata) : undefined,
    };
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number(error.status) : 0;
    const message = error instanceof Error ? error.message : String(error);
    if (status === 429) throw new GroundedError("quota", message);
    if ([404, 500, 503, 504].includes(status)) throw new GroundedError("unavailable", message);
    throw new GroundedError("failed", signal.aborted ? "timed out" : message);
  }
}

/**
 * A Live session for one turn: the question goes in as text, the answer comes back as speech with its
 * transcript, and the session ends when the turn does. The audio itself is dropped.
 */
async function askLive(
  ai: GoogleGenAI,
  model: string,
  system: string,
  prompt: string,
  signal: AbortSignal,
): Promise<GroundedAnswer> {
  const transcript: string[] = [];
  const written: string[] = [];
  const metadata: GroundingMetadata[] = [];
  let usage: Record<string, number> | undefined;
  let settle!: (error?: GroundedError) => void;
  const finished = new Promise<GroundedError | undefined>((resolve) => {
    settle = resolve;
  });
  const onMessage = (message: LiveServerMessage) => {
    const content = message.serverContent;
    if (content?.outputTranscription?.text) transcript.push(content.outputTranscription.text);
    for (const part of content?.modelTurn?.parts ?? []) {
      if (part.text && !part.thought) written.push(part.text);
    }
    if (content?.groundingMetadata) metadata.push(content.groundingMetadata);
    if (message.usageMetadata) usage = numbers(message.usageMetadata);
    if (content?.turnComplete) settle();
  };
  let session: Awaited<ReturnType<GoogleGenAI["live"]["connect"]>> | undefined;
  const abort = () => settle(new GroundedError("failed", "timed out"));
  signal.addEventListener("abort", abort, { once: true });
  try {
    session = await ai.live.connect({
      model,
      config: {
        responseModalities: [Modality.AUDIO],
        outputAudioTranscription: {},
        systemInstruction: system,
        tools: [{ googleSearch: {} }],
      },
      callbacks: {
        onmessage: onMessage,
        onerror: (e: { message?: string }) => settle(new GroundedError("unavailable", e?.message || "WebSocket error")),
        onclose: (e: { code?: number; reason?: string }) => settle(closeError(e?.code, e?.reason)),
      },
    });
    session.sendClientContent({ turns: [{ role: "user", parts: [{ text: prompt }] }], turnComplete: true });
  } catch (error) {
    settle(
      error instanceof GroundedError
        ? error
        : new GroundedError("unavailable", error instanceof Error ? error.message : String(error)),
    );
  }
  const error = await finished;
  signal.removeEventListener("abort", abort);
  try {
    session?.close();
  } catch {
    // Already closed.
  }
  if (error) throw error;
  return {
    text: (transcript.length ? transcript : written).join("").trim(),
    model,
    ...grounding(metadata),
    usage,
  };
}

/**
 * Why a Live session closed before its turn ended: 1011 with "quota" is the free tier's limit (Google sends the
 * same words as the REST API's 429), 1007 and 1008 a request it won't take; anything else is a dropped line.
 */
function closeError(code?: number, reason?: string): GroundedError {
  const why = `Live session closed (${code ?? "?"}${reason ? `: ${reason}` : ""})`;
  if (/quota|rate limit|resource.?exhausted/i.test(reason ?? "")) return new GroundedError("quota", why);
  if (code === 1007 || code === 1008) return new GroundedError("failed", why);
  return new GroundedError("unavailable", why);
}

/** Every grounding message of an answer, merged: the queries once each, the last Search Suggestions. */
function grounding(all: (GroundingMetadata | undefined)[]) {
  const queries = new Set<string>();
  const pages: GroundedPage[] = [];
  const supports: GroundedSupport[] = [];
  let suggestionsHtml: string | undefined;
  for (const g of all) {
    if (!g) continue;
    g.webSearchQueries?.forEach((q) => q && queries.add(q));
    if (g.searchEntryPoint?.renderedContent) suggestionsHtml = g.searchEntryPoint.renderedContent;
    const offset = pages.length;
    for (const chunk of g.groundingChunks ?? []) {
      pages.push({ uri: chunk.web?.uri ?? "", title: chunk.web?.title ?? chunk.web?.domain ?? undefined });
    }
    for (const s of g.groundingSupports ?? []) {
      supports.push({
        text: s.segment?.text ?? undefined,
        startByte: s.segment?.startIndex ?? undefined,
        endByte: s.segment?.endIndex ?? undefined,
        pages: (s.groundingChunkIndices ?? []).map((i) => i + offset),
      });
    }
  }
  return { queries: [...queries], suggestionsHtml, pages, supports };
}

function numbers(value: object): Record<string, number> {
  return Object.fromEntries(Object.entries(value).filter((e): e is [string, number] => typeof e[1] === "number"));
}

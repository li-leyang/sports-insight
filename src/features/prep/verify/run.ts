/**
 * Runs a prep's web check (see claims.ts and search.ts): lists its claims and holds them against the site's
 * data (correcting the prep where it contradicts the data), then checks the rest with Google Search, within the
 * site's daily limit, and saves the result on the prep. Never throws.
 *
 * Nothing is asked twice: a check whose input (the prep's text, the site's data and the check's setup) hasn't
 * changed is answered from the saved one, and the Google Search step is reused as long as the claims it checked
 * are the same.
 */
import "server-only";

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { geminiClient, ThinkingLevel, type GoogleGenAI } from "@/lib/gemini/client";
import { askWithGoogleSearch, GroundedError } from "@/lib/gemini/grounded";
import type { Database } from "@/lib/supabase/database.types";
import type { PrepEvent } from "../events";
import type { CheckModels } from "../provider";
import { finishWebCheck, saveVerification, startWebCheck } from "../store";
import { resolveRedirect } from "../writers/gemini";
import { applyCorrections, CLAIMS_JSON_SCHEMA, claimsPrompt, readClaims, webClaims, type FoundClaim } from "./claims";
import { readWebLines, safeSuggestions, searchPrompt } from "./search";
import { CHECK_VERSION, type CheckedClaim, type OfflineReason, type Verification, type WebLine } from "./types";
import { dateTimeFormat } from "@/lib/intl";

/** Most the claims step may take on one model. */
const CHECK_TIMEOUT_MS = 60_000;
/** Most the Google Search step may take (a Live answer is spoken, so it takes about as long as reading it out). */
const SEARCH_TIMEOUT_MS = 150_000;

export interface CheckOptions {
  supabase: SupabaseClient<Database>;
  prep: { id: string; content: string; verification?: Verification };
  /** The site's data on the game (groundingText) and its page (ESPN's game page). */
  siteData: string;
  dataUrl: string;
  models: CheckModels;
  /** When the check must be done (epoch ms). */
  deadline: number;
  emit: (event: PrepEvent) => void;
  now?: () => Date;
  /** For the tests: the Gemini client (else the server's). */
  ai?: GoogleGenAI;
}

const hash = (...parts: unknown[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32);

/** "2027-01-02": the day in US Eastern time, as the prompts give it. */
const easternDay = (at: Date) => dateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(at);

export async function checkPrep(
  options: CheckOptions,
): Promise<{ verification: Verification; content: string; error?: string }> {
  const { supabase, prep, siteData, dataUrl, models, deadline, emit } = options;
  const now = options.now ?? (() => new Date());
  const inputHash = (content: string) => hash(CHECK_VERSION, content, siteData, models.check, models.search ?? "");
  const saved = prep.verification;
  if (saved?.state === "done" && saved.inputHash === inputHash(prep.content)) {
    return { verification: saved, content: prep.content };
  }
  const startedAt = now().toISOString();
  // A check that couldn't run keeps the last good one, if there is one.
  const failed = async (error: string) => {
    if (saved && saved.state !== "failed") return { verification: saved, content: prep.content, error };
    const verification: Verification = { version: CHECK_VERSION, state: "failed", error, startedAt, claims: [] };
    await saveVerification(supabase, prep.id, verification);
    return { verification, content: prep.content, error };
  };
  const ai = options.ai ?? geminiClient();
  // The Live API is on v1beta (the SDK's default, v1, has the REST models only).
  const searchAi = options.ai ?? geminiClient({ apiVersion: "v1beta" });
  if (!ai || !searchAi) return failed("not_configured");

  // 1. The claims, held against the site's data.
  emit({ type: "check", phase: "data" });
  const found = await findClaims(ai, models.check, prep.content, siteData, easternDay(now()));
  if ("error" in found) return failed(found.error);
  const { content, fixed } = applyCorrections(prep.content, found.claims);
  const toSearch = webClaims(found.claims);

  // 2. The rest, with Google Search, reusing the last answer for the same claims.
  const searchHash = hash(
    CHECK_VERSION,
    models.search ?? "",
    toSearch.map((c) => [c.id, c.quote]),
  );
  let web: Verification["web"];
  let offline: OfflineReason | undefined;
  let retryAt: string | undefined;
  if (toSearch.length === 0) {
    // Nothing the web needs to settle.
  } else if (saved?.web && saved.searchHash === searchHash) {
    web = saved.web;
  } else if (!models.search) {
    offline = "off";
  } else if (deadline - Date.now() < 45_000) {
    offline = "time";
  } else {
    emit({ type: "check", phase: "search" });
    const searched = await search(options, searchAi, models.search, toSearch, easternDay(now()));
    if ("offline" in searched) ({ offline, retryAt } = searched);
    else web = searched.web;
  }

  const claims = found.claims.map((c, i): CheckedClaim => {
    const base = { id: c.id, n: i + 1, section: c.section, ...(c.basis ? { basis: c.basis } : {}) };
    if (c.data === "match") return { ...base, quote: c.quote, status: "verified", by: "data" };
    if (c.data === "conflict") {
      return fixed.has(c.id)
        ? { ...base, quote: c.correction!, original: c.quote, status: "conflict", by: "data" }
        : { ...base, quote: c.quote, status: "conflict", by: "data" };
    }
    const line = web?.lines.find((l) => l.id === c.id);
    return line
      ? { ...base, quote: c.quote, status: line.status, by: "web" }
      : { ...base, quote: c.quote, status: "unverified", by: "none" };
  });
  const verification: Verification = {
    version: CHECK_VERSION,
    // Without the web when some claims needed it and the search didn't run: the page says so.
    state: offline ? "offline" : "done",
    ...(offline ? { offline } : {}),
    ...(retryAt ? { retryAt } : {}),
    startedAt,
    checkedAt: now().toISOString(),
    inputHash: inputHash(content),
    ...(web ? { searchHash } : {}),
    checkModel: found.model,
    claims,
    data: { url: dataUrl, at: startedAt },
    ...(web ? { web } : {}),
  };
  await saveVerification(supabase, prep.id, verification, content !== prep.content ? content : undefined);
  return { verification, content };
}

async function findClaims(
  ai: GoogleGenAI,
  models: string[],
  content: string,
  siteData: string,
  today: string,
): Promise<{ claims: FoundClaim[]; model: string } | { error: string }> {
  const { system, user } = claimsPrompt(content, siteData, today);
  let error = "busy";
  for (const model of models) {
    try {
      const res = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: user }] }],
        config: {
          systemInstruction: system,
          responseMimeType: "application/json",
          responseJsonSchema: CLAIMS_JSON_SCHEMA,
          temperature: 0.1,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 8_192,
          abortSignal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
        },
      });
      let raw: unknown;
      try {
        raw = res.text ? JSON.parse(res.text) : undefined;
      } catch {
        raw = undefined;
      }
      if (raw === undefined) {
        error = "error";
        continue;
      }
      return { claims: readClaims(raw, content), model: res.modelVersion ?? model };
    } catch (e) {
      const status = typeof e === "object" && e && "status" in e ? Number(e.status) : 0;
      error = status === 429 ? "quota" : "busy";
      if ([429, 404, 500, 503, 504].includes(status) || (e instanceof Error && e.name === "TimeoutError")) continue;
      console.error(`Prep check on ${model} failed`, e);
      return { error: "error" };
    }
  }
  return { error };
}

async function search(
  { supabase, prep, deadline }: CheckOptions,
  ai: GoogleGenAI,
  model: string,
  claims: FoundClaim[],
  today: string,
): Promise<{ web: NonNullable<Verification["web"]> } | { offline: OfflineReason; retryAt?: string }> {
  let call: Awaited<ReturnType<typeof startWebCheck>>;
  try {
    call = await startWebCheck(supabase, prep.id, model);
  } catch (error) {
    // The counter is missing (the migration hasn't run) or unreachable: better no search than an uncounted one.
    console.error(error);
    return { offline: "error" };
  }
  // None left today, or Google turned her last one away for quota a few minutes ago.
  if (!("id" in call)) return { offline: call.dayLeft === 0 ? "limit" : "quota", retryAt: call.retryAt };
  const { system, user } = searchPrompt(claims, today);
  try {
    const answer = await askWithGoogleSearch(ai, {
      model,
      system,
      prompt: user,
      signal: AbortSignal.timeout(Math.max(10_000, Math.min(SEARCH_TIMEOUT_MS, deadline - Date.now()))),
    });
    await finishWebCheck(supabase, call.id, "done");
    const lines = readWebLines(
      answer,
      claims.map((c) => c.id),
    );
    return {
      web: {
        model: answer.model,
        lines: await resolveSources(lines),
        queries: answer.queries,
        suggestionsHtml: safeSuggestions(answer.suggestionsHtml),
      },
    };
  } catch (error) {
    const kind = error instanceof GroundedError ? error.kind : "failed";
    await finishWebCheck(supabase, call.id, kind === "quota" ? "quota" : "failed");
    console.error(`Prep web check on ${model} failed`, error);
    return { offline: kind === "quota" ? "quota" : kind === "unavailable" ? "busy" : "error" };
  }
}

/** Google's redirect links, followed once to the pages they lead to, so each source shows its real site. */
async function resolveSources(lines: WebLine[]): Promise<WebLine[]> {
  return Promise.all(
    lines.map(async (l) => ({
      ...l,
      sources: await Promise.all(l.sources.map(async (s) => ({ ...s, url: await resolveRedirect(s.url) }))),
    })),
  );
}

import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { siteZhNames } from "@/i18n/site-zh-names";
import { getAllowedUser } from "@/lib/auth";
import type { Database, Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import type { PartialReason, Source } from "./events";
import { readSavedInput, type PrepInput } from "./inputs";
import { PROVIDERS, type Provider } from "./provider";
import type { Quota, WebCheckQuota } from "./quota";
import { readVerification, type Verification } from "./verify/types";

type Client = SupabaseClient<Database>;
type Row = Tables<"pregame_preps">;

/** A run still "running" this long after it started was cut off (the function's time limit is 5 minutes). */
const STALE_AFTER_MS = 6 * 60_000;

export type PrepStatus = "running" | "done" | "partial" | "failed";

export interface PrepSummary {
  id: string;
  createdAt: string;
  status: PrepStatus;
  input: PrepInput;
  /** Who wrote it; unset for a run that never reached a model. */
  provider?: Provider;
  model?: string;
}

export interface SavedPrep extends PrepSummary {
  gameId: string;
  content: string;
  sources: Source[];
  knownUrls: string[];
  searches: string[];
  /** For a partial or failed run: why. */
  error?: string;
  /** False when it was written without web search (only the site's data and her notes). */
  webSearch?: boolean;
  /** The web check of its facts, once one has run. */
  verification?: Verification;
}

export function modelOf(row: Pick<Row, "provider" | "model">): { provider?: Provider; model?: string } {
  return {
    provider: PROVIDERS.find((p) => p === row.provider),
    model: row.model ?? undefined,
  };
}

export function statusOf(row: Pick<Row, "status" | "created_at">, now = Date.now()): PrepStatus {
  if (row.status === "running" && now - Date.parse(row.created_at) > STALE_AFTER_MS) return "partial";
  return row.status;
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

const sources = (value: unknown): Source[] =>
  Array.isArray(value)
    ? value.flatMap((v) =>
        v && typeof v === "object" && typeof (v as Source).url === "string"
          ? [
              {
                url: (v as Source).url,
                title: typeof (v as Source).title === "string" ? (v as Source).title : undefined,
              },
            ]
          : [],
      )
    : [];

/**
 * What the game page shows: her preps for the game (newest first), the one to open, and her quota.
 * `undefined` when the feature can't be used (not signed in, or Supabase not configured).
 */
export async function loadGamePreps(
  gameId: string,
  openId?: string,
): Promise<{ list: PrepSummary[]; open?: SavedPrep; quota: Quota; webChecks?: WebCheckQuota } | undefined> {
  const [user, supabase] = await Promise.all([getAllowedUser(), createClient()]);
  if (!user || !supabase) return undefined;
  const [list, quota, webChecks] = await Promise.all([
    supabase
      .from("pregame_preps")
      .select("id, created_at, status, inputs, provider, model")
      .eq("game_id", gameId)
      .order("created_at", { ascending: false })
      .limit(50),
    readQuota(supabase),
    readWebCheckQuota(supabase),
  ]);
  if (list.error) throw new Error(`Reading preps failed: ${list.error.message}`);
  const summaries = list.data.map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    status: statusOf(row),
    input: readSavedInput(row.inputs),
    ...modelOf(row),
  }));
  const pick = summaries.find((s) => s.id === openId) ?? summaries[0];
  return { list: summaries, open: pick && (await readPrep(supabase, pick.id)), quota, webChecks };
}

export async function readPrep(supabase: Client, id: string): Promise<SavedPrep | undefined> {
  const { data, error } = await supabase
    .from("pregame_preps")
    .select(
      "id, game_id, created_at, status, inputs, provider, model, content, sources, known_urls, searches, error, web_search, verification",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Reading a prep failed: ${error.message}`);
  if (!data) return undefined;
  const status = statusOf(data);
  return {
    id: data.id,
    gameId: data.game_id,
    createdAt: data.created_at,
    status,
    input: readSavedInput(data.inputs),
    ...modelOf(data),
    // Preps written before the safety net (or a name the model left in English) get the site's names here.
    content: siteZhNames(data.content),
    sources: sources(data.sources),
    knownUrls: strings(data.known_urls),
    searches: strings(data.searches),
    error: data.error ?? (status === "partial" && data.status === "running" ? "interrupted" : undefined),
    webSearch: data.web_search ?? undefined,
    verification: readVerification(data.verification),
  };
}

async function readQuota(supabase: Client): Promise<Quota> {
  const { data, error } = await supabase.rpc("pregame_prep_quota").single();
  if (error || !data) throw new Error(`Reading the prep quota failed: ${error?.message}`);
  return { hourLeft: data.hour_left, dayLeft: data.day_left, retryAt: data.retry_at ?? undefined };
}

/**
 * How many web checks the site has left today (shared by everyone), or undefined before the migration that
 * adds them has run, so the page still shows without them.
 */
async function readWebCheckQuota(supabase: Client): Promise<WebCheckQuota | undefined> {
  const { data, error } = await supabase.rpc("prep_web_check_quota").single();
  if (error || !data) {
    console.error(`Reading the web check quota failed: ${error?.message}`);
    return undefined;
  }
  return { dayLeft: data.day_left, retryAt: data.retry_at ?? undefined };
}

/** Takes one of the day's web checks for her prep: its id, or how many are left today and when one can run. */
export async function startWebCheck(
  supabase: Client,
  prepId: string,
  model: string,
): Promise<{ id: string } | { dayLeft: number; retryAt?: string }> {
  const { data, error } = await supabase.rpc("start_prep_web_check", { prep: prepId, model_id: model }).single();
  if (error || !data) throw new Error(`Starting a web check failed: ${error?.message}`);
  return data.check_id ? { id: data.check_id } : { dayLeft: data.day_left, retryAt: data.retry_at ?? undefined };
}

export async function finishWebCheck(supabase: Client, id: string, result: "done" | "failed" | "quota") {
  const { error } = await supabase.rpc("finish_prep_web_check", { check_id: id, result });
  if (error) console.error(`Finishing web check ${id} failed`, error.message);
}

/** Saves a prep's web check, and its text when the check corrected it. */
export async function saveVerification(
  supabase: Client,
  id: string,
  verification: Verification,
  content?: string,
): Promise<boolean> {
  const { error } = await supabase
    .from("pregame_preps")
    .update({
      verification: verification as unknown as Row["verification"],
      ...(content !== undefined ? { content } : {}),
    })
    .eq("id", id);
  if (error) console.error(`Saving the check of prep ${id} failed`, error.message);
  return !error;
}

/** Starts a prep if she has runs left: its id, or when she can try again. */
export async function startPrep(
  supabase: Client,
  gameId: string,
  input: PrepInput,
  provider: Provider,
  model: string,
): Promise<{ id: string; createdAt: string } | { retryAt?: string }> {
  const { data, error } = await supabase
    .rpc("start_pregame_prep", { game: gameId, form: input, provider_id: provider, model_id: model })
    .single();
  if (error || !data) throw new Error(`Starting a prep failed: ${error?.message}`);
  if (!data.prep_id) return { retryAt: data.retry_at ?? undefined };
  return { id: data.prep_id, createdAt: new Date().toISOString() };
}

export interface PrepProgress {
  content: string;
  sources: Source[];
  knownUrls: string[];
  searches: string[];
}

/** Saves what a run has written so far. */
export async function saveProgress(supabase: Client, id: string, progress: PrepProgress): Promise<void> {
  const { error } = await supabase
    .from("pregame_preps")
    .update({
      content: progress.content,
      sources: progress.sources,
      known_urls: progress.knownUrls,
      searches: progress.searches,
    })
    .eq("id", id);
  if (error) console.error(`Saving prep ${id} failed`, error.message);
}

/** Saves a run's end: everything it wrote and how it ended. */
export async function finishPrep(
  supabase: Client,
  id: string,
  progress: PrepProgress,
  end: {
    status: "done" | "partial" | "failed";
    error?: PartialReason | string;
    model?: string;
    webSearch?: boolean;
    usage?: unknown;
  },
): Promise<boolean> {
  const { error } = await supabase
    .from("pregame_preps")
    .update({
      content: progress.content,
      sources: progress.sources,
      known_urls: progress.knownUrls,
      searches: progress.searches,
      status: end.status,
      error: end.error ?? null,
      ...(end.model ? { model: end.model } : {}),
      web_search: end.webSearch ?? null,
      usage: (end.usage ?? null) as Row["usage"],
      finished_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) console.error(`Finishing prep ${id} failed`, error.message);
  return !error;
}

/**
 * Gives back the run a prep took, when the provider turned it away before it wrote anything (the database
 * checks that it is hers, recent and empty).
 */
export async function refundRun(supabase: Client, prepId: string): Promise<void> {
  const { error } = await supabase.rpc("refund_pregame_prep_run", { prep: prepId });
  if (error) console.error(`Refunding prep ${prepId} failed`, error.message);
}

/** Deletes one of her preps. Her quota stays as it was (runs are counted apart from preps). */
export async function deletePrep(supabase: Client, id: string): Promise<boolean> {
  const { error } = await supabase.from("pregame_preps").delete().eq("id", id);
  return !error;
}

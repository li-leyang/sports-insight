import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getAllowedUser } from "@/lib/auth";
import type { Database, Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import type { PartialReason, Source } from "./events";
import { readSavedInput, type PrepInput } from "./inputs";
import { PROVIDERS, type Provider } from "./provider";
import type { Quota } from "./quota";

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
  content: string;
  sources: Source[];
  knownUrls: string[];
  searches: string[];
  /** For a partial or failed run: why. */
  error?: string;
  /** False when it was written without web search (only the site's data and her notes). */
  webSearch?: boolean;
}

/** Postgres and PostgREST codes for a table or function that isn't there: the migration hasn't been run. */
export function isMissingSchema(error: { code?: string } | null | undefined): boolean {
  return ["42P01", "42883", "PGRST202", "PGRST205"].includes(error?.code ?? "");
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
 * `undefined` when the feature can't be used yet (not signed in, Supabase or the migration missing).
 */
export async function loadGamePreps(
  gameId: string,
  openId?: string,
): Promise<{ list: PrepSummary[]; open?: SavedPrep; quota: Quota } | { unavailable: "not_set_up" } | undefined> {
  const [user, supabase] = await Promise.all([getAllowedUser(), createClient()]);
  if (!user || !supabase) return undefined;
  const [list, quota] = await Promise.all([
    supabase
      .from("pregame_preps")
      .select("id, created_at, status, inputs, provider, model")
      .eq("game_id", gameId)
      .order("created_at", { ascending: false })
      .limit(50),
    readQuota(supabase),
  ]);
  if (isMissingSchema(list.error) || quota === "not_set_up") return { unavailable: "not_set_up" };
  if (list.error) throw new Error(`Reading preps failed: ${list.error.message}`);
  const summaries = list.data.map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    status: statusOf(row),
    input: readSavedInput(row.inputs),
    ...modelOf(row),
  }));
  const pick = summaries.find((s) => s.id === openId) ?? summaries[0];
  return { list: summaries, open: pick && (await readPrep(supabase, pick.id)), quota };
}

async function readPrep(supabase: Client, id: string): Promise<SavedPrep | undefined> {
  const { data, error } = await supabase
    .from("pregame_preps")
    .select(
      "id, created_at, status, inputs, provider, model, content, sources, known_urls, searches, error, web_search",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Reading a prep failed: ${error.message}`);
  if (!data) return undefined;
  const status = statusOf(data);
  return {
    id: data.id,
    createdAt: data.created_at,
    status,
    input: readSavedInput(data.inputs),
    ...modelOf(data),
    content: data.content,
    sources: sources(data.sources),
    knownUrls: strings(data.known_urls),
    searches: strings(data.searches),
    error: data.error ?? (status === "partial" && data.status === "running" ? "interrupted" : undefined),
    webSearch: data.web_search ?? undefined,
  };
}

export async function readQuota(supabase: Client): Promise<Quota | "not_set_up"> {
  const { data, error } = await supabase.rpc("pregame_prep_quota").single();
  if (isMissingSchema(error)) return "not_set_up";
  if (error || !data) throw new Error(`Reading the prep quota failed: ${error?.message}`);
  return { hourLeft: data.hour_left, dayLeft: data.day_left, retryAt: data.retry_at ?? undefined };
}

/** Starts a prep if she has runs left: its id, or when she can try again. */
export async function startPrep(
  supabase: Client,
  gameId: string,
  input: PrepInput,
  provider: Provider,
  model: string,
): Promise<{ id: string; createdAt: string } | { retryAt?: string } | "not_set_up"> {
  const { data, error } = await supabase
    .rpc("start_pregame_prep", { game: gameId, form: input, provider_id: provider, model_id: model })
    .single();
  if (isMissingSchema(error)) return "not_set_up";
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

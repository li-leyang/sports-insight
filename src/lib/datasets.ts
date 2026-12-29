/**
 * Generated data files (data/*.json, written by the `npm run sync:*` scripts) as fresh as they can be: a scheduled
 * job (.github/workflows/datasets.yml) reruns the scripts against their sources and stores each file in Supabase
 * (`datasets`, migration 0017) with the time its sources were read. Pages get the newer of that copy and the one
 * committed with the code, so they work the same without Supabase, before the migration is applied, or when the
 * job is down; the stamp then shows how old the data is and turns amber when it is late.
 */
import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { createAnonClient } from "@/lib/supabase/anon";

export interface Dataset<T> {
  data: T;
  /** When the file's sources were read (ISO); undefined for an old committed file without a stamp. */
  fetchedAt?: string;
  /** The latest scheduled refresh failed, so this is the last good copy. */
  failed: boolean;
  /** Where this copy came from. */
  origin: "stored" | "bundled";
}

interface Stored {
  data: unknown;
  fetchedAt: string;
  failed: boolean;
}

/** Postgres and PostgREST codes for a table that isn't there yet: the migration is not applied. */
const NOT_APPLIED = new Set(["42P01", "PGRST205"]);

/** The stored copy of a dataset, kept in the shared cache for an hour (the job refreshes at most daily). */
async function stored(key: string): Promise<Stored | undefined> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag(`dataset:${key}`);
  const db = createAnonClient();
  if (!db) return undefined;
  const { data, error } = await db
    .from("datasets")
    .select("data, fetched_at, attempted_at, error")
    .eq("key", key)
    .maybeSingle();
  if (error) {
    if (!NOT_APPLIED.has(error.code)) console.error(`Reading dataset ${key} failed`, error);
    return undefined;
  }
  if (!data) return undefined;
  return {
    data: data.data,
    fetchedAt: new Date(data.fetched_at).toISOString(),
    failed: Boolean(data.error) && Date.parse(data.attempted_at) >= Date.parse(data.fetched_at),
  };
}

/** Parsed copies by key and fetch time, so each copy is checked once per server instance, not per request. */
const parsedCopies = new Map<string, unknown>();
function parsedOnce<T>(id: string, file: unknown, parse: (file: unknown) => T | undefined): T | undefined {
  if (!parsedCopies.has(id)) {
    // Only the latest stored copy of each dataset is kept, beside the committed one.
    const key = id.slice(0, id.indexOf("@"));
    if (!id.endsWith("@bundled"))
      for (const old of parsedCopies.keys())
        if (old.startsWith(`${key}@`) && !old.endsWith("@bundled")) parsedCopies.delete(old);
    parsedCopies.set(id, parse(file));
  }
  return parsedCopies.get(id) as T | undefined;
}

/** `fetchedAt` of a generated file, as the sync scripts write it (scripts/lib/sources.mjs `writeData`). */
function fetchedAtOf(file: unknown): string | undefined {
  const at = (file as { fetchedAt?: unknown } | null)?.fetchedAt;
  return typeof at === "string" && !Number.isNaN(Date.parse(at)) ? at : undefined;
}

/**
 * The newer of the stored and the committed copy of a data file, read with `parse` (which returns undefined for
 * the wrong shape, e.g. a zod schema's `safeParse`): a bad upload falls back to the committed file instead of
 * breaking pages.
 */
export async function dataset<T>(
  key: string,
  bundled: unknown,
  parse: (file: unknown) => T | undefined,
): Promise<Dataset<T>> {
  const copy = await stored(key).catch((error: unknown) => {
    console.error(`Reading dataset ${key} failed`, error);
    return undefined;
  });
  const bundledAt = fetchedAtOf(bundled);
  const parsed = copy && parsedOnce(`${key}@${copy.fetchedAt}`, copy.data, parse);
  if (copy && parsed === undefined) console.error(`Dataset ${key}: the stored copy has the wrong shape`);
  if (copy && parsed !== undefined && (!bundledAt || Date.parse(copy.fetchedAt) >= Date.parse(bundledAt))) {
    return { data: parsed, fetchedAt: copy.fetchedAt, failed: copy.failed, origin: "stored" };
  }
  const data = parsedOnce(`${key}@bundled`, bundled, parse);
  if (data === undefined) throw new Error(`Dataset ${key}: the committed file has the wrong shape`);
  return { data, fetchedAt: bundledAt, failed: copy?.failed ?? false, origin: "bundled" };
}

/** `parse` for `dataset` from a zod schema. */
export const withSchema =
  <T>(schema: { safeParse: (data: unknown) => { success: true; data: T } | { success: false } }) =>
  (file: unknown): T | undefined => {
    const result = schema.safeParse(file);
    return result.success ? result.data : undefined;
  };

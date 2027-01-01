/**
 * The database schema the code needs, and whether production has it (docs/operations.md, Migrations).
 * Migrations are run by hand in Supabase's SQL editor; from 0032 on each one records its number, and
 * `public.schema_version()` answers the highest number run without a gap. The code needs the highest migration in
 * supabase/migrations, read from the file names, so there is no second number to keep in step.
 * Used by scripts/check-schema-version.mjs (the Release workflow's gate) and the PR check in ci.yml; the pure
 * functions are unit tested in tests/unit/schema-version.test.ts.
 */

import { readdirSync } from "node:fs";

/** The first migration that records itself (0032_schema_version.sql). */
export const FIRST_VERSIONED = 32;

export const MIGRATIONS_DIR = "supabase/migrations";

const MIGRATION_FILE = /^(\d{4})_[a-z0-9_]+\.sql$/;

/** @typedef {{ version: number, file: string }} Migration */

/**
 * The migration files among `names`, as `{ version, file }` in order; anything else is ignored.
 * @param {string[]} names
 * @returns {Migration[]}
 */
export function migrationsIn(names) {
  return names
    .flatMap((file) => {
      const match = MIGRATION_FILE.exec(file);
      return match ? [{ version: Number(match[1]), file }] : [];
    })
    .sort((a, b) => a.version - b.version);
}

/** The migrations in the repository's supabase/migrations (or `dir`). */
export function readMigrations(dir = MIGRATIONS_DIR) {
  return migrationsIn(readdirSync(dir));
}

/**
 * The schema version the code needs: the highest migration's number.
 * @param {Migration[]} migrations
 */
export function expectedVersion(migrations) {
  if (!migrations.length) throw new Error("No migrations found");
  return migrations[migrations.length - 1].version;
}

/**
 * The migrations a database at `version` still has to run, in order.
 * @param {Migration[]} migrations
 * @param {number} version
 */
export function missingMigrations(migrations, version) {
  return migrations.filter((m) => m.version > version);
}

const BUMP = /insert\s+into\s+public\.applied_migrations\s*\(\s*version\s*\)\s*values\s*\(\s*(\d+)\s*\)/gi;

/**
 * The version a migration's SQL records, when its last statement is the bump from supabase/migration-template.sql;
 * undefined when it records none or records it before something else.
 * @param {string} sql
 * @returns {number | undefined}
 */
export function recordedVersion(sql) {
  const code = sql.replace(/--[^\n]*/g, "").trim();
  const bumps = [...code.matchAll(BUMP)];
  const last = bumps[bumps.length - 1];
  if (!last) return undefined;
  const rest = code.slice(last.index + last[0].length).trim();
  return /^on\s+conflict\s*\(\s*version\s*\)\s*do\s+nothing\s*;?$/i.test(rest) ? Number(last[1]) : undefined;
}

/**
 * Asks a Supabase project for its schema version with the publishable key. A project that has no
 * `schema_version()` yet (PostgREST's PGRST202, function not found) is below the first versioned migration.
 * Throws on anything else (no answer, a refused key), since a gate that can't tell must not pass.
 * @param {string} url
 * @param {string} key
 * @param {{ fetch?: (url: URL, init: RequestInit) => Promise<Response> }} [options]
 * @returns {Promise<{ version: number, hasFunction: boolean }>}
 */
export async function fetchSchemaVersion(url, key, { fetch: get = fetch } = {}) {
  const res = await get(new URL("/rest/v1/rpc/schema_version", url), {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json", accept: "application/json" },
    body: "{}",
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  if (res.ok && Number.isInteger(body)) return { version: body, hasFunction: true };
  if (res.status === 404 && body?.code === "PGRST202") return { version: FIRST_VERSIONED - 1, hasFunction: false };
  throw new Error(`schema_version() answered HTTP ${res.status}: ${text.slice(0, 300)}`);
}

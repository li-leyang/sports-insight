#!/usr/bin/env node
/**
 * The Release workflow's gate: fails, naming the files to run, when production's database is behind the
 * migrations in this checkout, so code that reads a table production doesn't have yet is never deployed.
 * Reads NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (production's) and makes one read-only
 * call, `public.schema_version()`. Usage: `node scripts/check-schema-version.mjs`. See docs/operations.md, Migrations.
 */

import { appendFileSync } from "node:fs";
import {
  expectedVersion,
  fetchSchemaVersion,
  FIRST_VERSIONED,
  MIGRATIONS_DIR,
  missingMigrations,
  readMigrations,
} from "./lib/schema-version.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** A GitHub error annotation when run in Actions (on the run's page), and the same on stderr. */
function fail(title, lines) {
  if (process.env.GITHUB_ACTIONS) {
    console.log(`::error title=${title}::${lines.join("%0A")}`);
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## ${title}\n\n${lines.join("\n\n")}\n`);
    }
  }
  console.error(`${title}\n${lines.join("\n")}`);
  process.exit(1);
}

if (!url || !key) {
  fail("Schema not checked", [
    "Set the NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY repository secrets (production's, as on Vercel) so the release can check production's database before deploying.",
  ]);
}

const migrations = readMigrations();
const expected = expectedVersion(migrations);

// A few tries, as one dropped request shouldn't fail a release; a wrong answer fails at once.
let found;
for (let attempt = 1; ; attempt++) {
  try {
    found = await fetchSchemaVersion(url, key);
    break;
  } catch (error) {
    const network = error instanceof TypeError; // fetch's "fetch failed"
    if (!network || attempt === 3) {
      fail("Schema not checked", [
        `Could not read production's schema version: ${error instanceof Error ? error.message : error}`,
        "Nothing was deployed. Re-run this workflow once Supabase answers.",
      ]);
    }
    console.log(`Supabase didn't answer (${error.message}), trying again`);
    await new Promise((resolve) => setTimeout(resolve, 5_000 * attempt));
  }
}

const { version, hasFunction } = found;
const missing = missingMigrations(migrations, version);
if (!missing.length) {
  console.log(`Production's schema is at ${version}; this release needs ${expected}.`);
  process.exit(0);
}

const files = missing.map((m) => `${MIGRATIONS_DIR}/${m.file}`);
fail(`Production's database needs ${missing.length === 1 ? "a migration" : `${missing.length} migrations`}`, [
  hasFunction
    ? `Production's schema is at ${version}; this release needs ${expected}.`
    : `Production has no schema version yet (public.schema_version() is missing, added by ${String(FIRST_VERSIONED).padStart(4, "0")}), so it counts as ${version}; this release needs ${expected}.`,
  `Nothing was deployed. In the Supabase SQL editor, run ${files.length === 1 ? files[0] : `these files, in this order: ${files.join(", ")}`}.`,
  "Each file is safe to run twice. Then open the latest failed Release run and choose Re-run failed jobs to deploy.",
]);

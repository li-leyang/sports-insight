/**
 * Stores freshly synced data files in Supabase (`datasets`, supabase/migrations/0017_datasets.sql), so the app
 * shows them without a deploy (src/lib/datasets.ts). Run by .github/workflows/datasets.yml after each sync script.
 *
 *   node scripts/publish-datasets.mjs data/nba-records.json data/salaries/2027.json
 *   node scripts/publish-datasets.mjs --failed "sync:records exited 1" data/nba-records.json
 *
 * A file's key is its name under data/ with "/" as "-" ("salaries-2027"). Files must carry `fetchedAt`, which the
 * sync scripts write. Needs NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and DATASET_WRITE_TOKEN.
 */
import { readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";

const DATA = resolve(import.meta.dirname, "../data");

const datasetKey = (path) =>
  relative(DATA, resolve(path))
    .replace(/\.json$/, "")
    .replaceAll("/", "-");

async function rpc(name, body) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const token = process.env.DATASET_WRITE_TOKEN;
  if (!url || !key || !token) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and DATASET_WRITE_TOKEN");
  }
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ token, ...body }),
  });
  if (!res.ok) throw new Error(`${name} failed (${res.status}): ${await res.text()}`);
}

async function main(args) {
  const failed = args[0] === "--failed" ? args[1] : undefined;
  const files = failed === undefined ? args : args.slice(2);
  if (!files.length) throw new Error("Name the data files to publish");
  for (const path of files) {
    const key = datasetKey(path);
    if (!/^[a-z0-9-]{2,60}$/.test(key)) throw new Error(`${path} is not a data file`);
    if (failed !== undefined) {
      await rpc("dataset_failed", { key, error: failed });
      console.log(`${key}: marked failed`);
      continue;
    }
    const data = JSON.parse(await readFile(path, "utf8"));
    if (!data.fetchedAt) throw new Error(`${path} has no fetchedAt; rerun its sync script`);
    await rpc("save_dataset", { key, data, fetched_at: data.fetchedAt });
    console.log(`${key}: stored, sources read ${data.fetchedAt}`);
  }
}

await main(process.argv.slice(2));

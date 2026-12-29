#!/usr/bin/env node
/**
 * Waits until the live site reports the version just deployed, so the Release workflow fails if production
 * didn't pick it up. Usage: `node scripts/check-live-version.mjs <site url> <version>`, e.g.
 * `node scripts/check-live-version.mjs https://sports-insight-delta.vercel.app 0.1.4`.
 * Retries for up to three minutes, as the production domain can take a moment to move to a new deploy.
 */

import { cleanVersion } from "./lib/version.mjs";

const [site, wanted] = process.argv.slice(2);
const version = cleanVersion(wanted);
if (!site || !version) {
  console.error("Usage: node scripts/check-live-version.mjs <site url> <version>");
  process.exit(2);
}

const url = new URL("/api/version", site);
const deadline = Date.now() + 3 * 60_000;
let seen = "nothing";
while (Date.now() < deadline) {
  try {
    const res = await fetch(url, { cache: "no-store", headers: { "cache-control": "no-cache" } });
    const body = res.ok ? await res.json() : undefined;
    seen = body?.version ?? `HTTP ${res.status}`;
    if (seen === version) {
      console.log(`${url} reports v${version}`);
      process.exit(0);
    }
  } catch (error) {
    seen = String(error);
  }
  console.log(`${url} reports ${seen}, waiting for ${version}`);
  await new Promise((resolve) => setTimeout(resolve, 10_000));
}
console.error(`${url} still reports ${seen}, not ${version}`);
process.exit(1);

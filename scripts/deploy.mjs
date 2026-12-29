#!/usr/bin/env node
/**
 * Deploys this checkout to Vercel with its version, which the CLI upload can't work out by itself (it leaves
 * .git behind). `npm run deploy` deploys to production; `npm run deploy -- --preview` makes a preview.
 * Any other arguments go on to `vercel deploy` (for example `--token`).
 *
 * Production needs a clean checkout of a released commit (one with a `vX.Y.Z` tag from the Release
 * workflow), so the version on screen always names exactly what is live. Previews may be anything; untagged
 * work shows as "0.1.4-dev".
 */

import { spawnSync } from "node:child_process";
import { git, readGitVersion } from "./lib/version.mjs";

const args = process.argv.slice(2);
const preview = args.includes("--preview");
const rest = args.filter((a) => a !== "--preview");

function fail(message) {
  console.error(`\nNot deploying: ${message}\n`);
  process.exit(1);
}

// Pick up release tags the workflow has created since the last fetch.
if (git(["fetch", "--tags", "--quiet", "origin"]) === undefined) {
  console.warn("Could not fetch tags from origin; using the tags already here.");
}

const { version, exact, sha, dirty } = readGitVersion();
if (!sha) fail("this isn't a git checkout, so there is no version to deploy.");
if (!preview) {
  if (dirty) fail("the working tree has uncommitted changes. Deploy a clean checkout of a released commit.");
  if (!exact) {
    fail(
      `${sha.slice(0, 7)} has no release tag. Merge it to main and wait for the Release workflow to tag it ` +
        "(it shows on the repo's Releases page), then check out that commit and deploy again.",
    );
  }
}

console.log(`Deploying v${version} (${sha.slice(0, 7)}) to ${preview ? "a preview" : "production"}`);
const vercelArgs = [
  "--yes",
  "vercel",
  "deploy",
  "--yes",
  ...(preview ? [] : ["--prod"]),
  "--build-env",
  `APP_VERSION=${version}`,
  "--build-env",
  `APP_COMMIT_SHA=${sha}`,
  ...rest,
];
const { status } = spawnSync("npx", vercelArgs, { stdio: "inherit" });
process.exit(status ?? 1);

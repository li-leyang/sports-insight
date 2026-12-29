#!/usr/bin/env node
/**
 * Tags the commit just pushed to main with the next release (`v0.1.4`) and publishes a GitHub Release for it,
 * with notes listing the merged pull requests. Run by .github/workflows/release.yml; needs `gh` and GH_TOKEN.
 *
 * Safe to rerun: a commit that already has a release tag keeps it (and is deployed again), and a commit that a
 * later release already contains (an old run started again) is skipped. Writes `tag=` (empty when skipped) to $GITHUB_OUTPUT.
 */

import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { git, highestRelease, nextVersion, readMajorMinor, releasesIn } from "./lib/version.mjs";

const lines = (text) => (text ? text.split("\n").filter(Boolean) : []);

function output(tag) {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `tag=${tag}\n`);
}

const sha = git(["rev-parse", "HEAD"]);
if (!sha) throw new Error("Not in a git checkout");
// The workflow checks out with full history; this makes sure tags created since are known too.
git(["fetch", "--tags", "--force", "--quiet", "origin"]);

const onHead = lines(git(["tag", "--points-at", "HEAD"]));
// Releases of later commits that include this one: this run is an old one started again, and deploying it
// would roll production back.
const later = releasesIn(lines(git(["tag", "--contains", "HEAD", "--list", "v*"])).filter((t) => !onHead.includes(t)));
if (later.length) {
  console.log(`${sha} is already part of a later release; nothing to do`);
  output("");
  process.exit(0);
}

const existing = highestRelease(onHead);
if (existing) {
  console.log(`${sha} is already released as v${existing}`);
  output(`v${existing}`);
  process.exit(0);
}

const tag = `v${nextVersion(lines(git(["tag", "--list", "v*"])), readMajorMinor())}`;
console.log(`Releasing ${sha} as ${tag}`);
// Creates the tag on GitHub at this commit, then the release; notes come from the pull requests merged since
// the previous release.
execFileSync("gh", ["release", "create", tag, "--target", sha, "--title", tag, "--generate-notes"], {
  stdio: "inherit",
});
git(["fetch", "--tags", "--force", "--quiet", "origin"]);
output(tag);

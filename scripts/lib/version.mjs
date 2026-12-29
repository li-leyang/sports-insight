/**
 * The app's version: major.minor.patch, e.g. 0.1.3.
 * Major.minor is the "version" in package.json (its patch is ignored); bumping either is a deliberate edit.
 * Patch counts releases: the Release workflow tags each push to main with the next free `vX.Y.Z` tag.
 * Used by next.config.ts (the version a build shows), scripts/deploy.mjs and scripts/release.mjs.
 * The pure functions are unit tested in tests/unit/version.test.ts.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const RELEASE_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;
const VERSION = /^(\d+)\.(\d+)\.(\d+|x)(-[0-9A-Za-z.-]+)?$/;
const SHA = /^[0-9a-f]{7,40}$/i;

/** `{ major, minor }` of a package.json version such as "0.1.0". */
export function majorMinorOf(packageVersion) {
  const match = /^(\d+)\.(\d+)\./.exec(String(packageVersion ?? "").trim());
  if (!match) throw new Error(`package.json "version" must look like 0.1.0, got ${JSON.stringify(packageVersion)}`);
  return { major: Number(match[1]), minor: Number(match[2]) };
}

/** The release tags among `tags` ("v0.1.3"), as numbers; anything else ("v0.1", "latest") is ignored. */
export function releasesIn(tags) {
  return tags.flatMap((tag) => {
    const match = RELEASE_TAG.exec(tag.trim());
    return match ? [{ major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) }] : [];
  });
}

/** The next release of `major.minor`: one past its highest patch among `tags`, or `X.Y.0` for the first. */
export function nextVersion(tags, { major, minor }) {
  const patches = releasesIn(tags)
    .filter((r) => r.major === major && r.minor === minor)
    .map((r) => r.patch);
  return `${major}.${minor}.${patches.length ? Math.max(...patches) + 1 : 0}`;
}

/** The highest release among `tags` ("0.1.3"), or undefined. */
export function highestRelease(tags) {
  const [top] = releasesIn(tags).sort((a, b) => b.major - a.major || b.minor - a.minor || b.patch - a.patch);
  return top && `${top.major}.${top.minor}.${top.patch}`;
}

/**
 * The version a build shows.
 * - A commit with a release tag is that release: "0.1.3".
 * - Anything else (untagged commits, local changes, `next dev`) is unreleased work towards the next patch:
 *   "0.1.4-dev", or "0.1.x-dev" when the tags aren't known (no git, or a clone without tags).
 * @param {{ headTags?: string[], allTags?: string[], majorMinor: { major: number, minor: number }, dev?: boolean }} build
 */
export function buildVersion({ headTags = [], allTags = [], majorMinor, dev = false }) {
  const tagged = highestRelease(headTags);
  if (tagged && !dev) return tagged;
  if (!releasesIn(allTags).length) return `${majorMinor.major}.${majorMinor.minor}.x-dev`;
  return `${nextVersion(allTags, majorMinor)}-dev`;
}

/** `value` as a version ("v0.1.3" -> "0.1.3"), or undefined when it isn't one. */
export function cleanVersion(value) {
  const version = String(value ?? "")
    .trim()
    .replace(/^v/, "");
  return VERSION.test(version) ? version : undefined;
}

/** `value` as a commit SHA (lowercase), or undefined. */
export function cleanSha(value) {
  const sha = String(value ?? "").trim();
  return SHA.test(sha) ? sha.toLowerCase() : undefined;
}

/** Runs git in `cwd`; undefined when git or the repository isn't there (Vercel CLI uploads have no .git). */
export function git(args, cwd = process.cwd()) {
  try {
    return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return undefined;
  }
}

const lines = (text) => (text ? text.split("\n").filter(Boolean) : []);

/** Major.minor from the package.json in `cwd`. */
export function readMajorMinor(cwd = process.cwd()) {
  return majorMinorOf(JSON.parse(readFileSync(`${cwd}/package.json`, "utf8")).version);
}

/**
 * The version and commit of the checkout in `cwd`, from git.
 * `exact` is the release tagged on HEAD, if any; `dirty` says the working tree has uncommitted changes.
 */
export function readGitVersion({ cwd = process.cwd(), dev = false } = {}) {
  const sha = cleanSha(git(["rev-parse", "HEAD"], cwd));
  const headTags = sha ? lines(git(["tag", "--points-at", "HEAD"], cwd)) : [];
  const allTags = sha ? lines(git(["tag", "--list", "v*"], cwd)) : [];
  const dirty = sha ? Boolean(git(["status", "--porcelain"], cwd)) : false;
  const majorMinor = readMajorMinor(cwd);
  return {
    version: buildVersion({ headTags, allTags, majorMinor, dev: dev || dirty }),
    exact: highestRelease(headTags),
    sha,
    dirty,
  };
}

/**
 * What a build shows, from (first that's set):
 * 1. `APP_VERSION` and `APP_COMMIT_SHA`, passed in by `npm run deploy` (Vercel CLI uploads have no .git);
 * 2. git in the build directory (local builds, CI, and Vercel's own git clones);
 * 3. Vercel's `VERCEL_GIT_COMMIT_SHA` for the commit, and "X.Y.x-dev" for the version.
 */
export function resolveBuild({ env = process.env, cwd = process.cwd(), dev = false } = {}) {
  const fromGit = readGitVersion({ cwd, dev });
  const passed = dev ? undefined : cleanVersion(env.APP_VERSION);
  return {
    version: passed ?? fromGit.version,
    sha: cleanSha(env.APP_COMMIT_SHA) ?? fromGit.sha ?? cleanSha(env.VERCEL_GIT_COMMIT_SHA),
  };
}

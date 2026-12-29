/** Which build of the app this is: its release version ("0.1.3"), commit and build time. */
export type BuildInfo = { version: string; commit: string | null; builtAt: string | null };

const VERSION = /^\d+\.\d+\.(\d+|x)(-[0-9A-Za-z.-]+)?$/;

/** A build's info from raw values, dropping anything malformed, so the page never shows "undefined". */
export function buildInfo(raw: { version?: string; commit?: string; builtAt?: string }): BuildInfo {
  const version = raw.version?.trim().replace(/^v/, "") ?? "";
  const commit = raw.commit?.trim().toLowerCase() ?? "";
  const builtAt = raw.builtAt?.trim() ?? "";
  return {
    version: VERSION.test(version) ? version : "dev",
    commit: /^[0-9a-f]{7,40}$/.test(commit) ? commit : null,
    builtAt: builtAt && !Number.isNaN(Date.parse(builtAt)) ? new Date(builtAt).toISOString() : null,
  };
}

/** This build, from the values next.config.ts writes in at build time. */
export const BUILD = buildInfo({
  version: process.env.NEXT_PUBLIC_APP_VERSION,
  commit: process.env.NEXT_PUBLIC_APP_COMMIT,
  builtAt: process.env.NEXT_PUBLIC_APP_BUILT_AT,
});

/** What the top bar shows: "v0.1.3", "v0.1.4-dev", or "dev". */
export function versionLabel(version: string): string {
  return version === "dev" ? "dev" : `v${version}`;
}

/** The commit's 7-character short SHA. */
export const shortSha = (commit: string) => commit.slice(0, 7);

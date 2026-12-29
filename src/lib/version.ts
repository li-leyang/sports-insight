import { z } from "zod";

/** Which build of the app this is: its release version ("0.1.3"), commit and build time. */
export type BuildInfo = { version: string; commit: string | null; builtAt: string | null };

const REPO = "https://github.com/li-leyang/sports-insight";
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

/** The commit on GitHub. */
export const commitUrl = (commit: string) => `${REPO}/commit/${commit}`;

/** The release on GitHub, for released versions only. */
export const releaseUrl = (version: string) =>
  /^\d+\.\d+\.\d+$/.test(version) ? `${REPO}/releases/tag/v${version}` : null;

const response = z.object({ version: z.string(), commit: z.string().nullable(), builtAt: z.string().nullable() });

/** The body of `/api/version`, or undefined if it isn't one (an error page, a captive portal). */
export function parseBuildInfo(body: unknown): BuildInfo | undefined {
  const parsed = response.safeParse(body);
  return parsed.success
    ? buildInfo({ ...parsed.data, commit: parsed.data.commit ?? "", builtAt: parsed.data.builtAt ?? "" })
    : undefined;
}

/**
 * Whether the server now runs a different build than the page: another version, or for the same version (a
 * redeploy, or two "-dev" previews) another commit. Unknowns never count as a change.
 */
export function isNewBuild(page: BuildInfo, server: BuildInfo): boolean {
  if (server.version === "dev" || page.version === "dev") return false;
  if (server.version !== page.version) return true;
  return Boolean(page.commit && server.commit && page.commit !== server.commit);
}

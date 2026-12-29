import { describe, expect, it } from "vitest";
import {
  buildVersion,
  cleanSha,
  cleanVersion,
  highestRelease,
  majorMinorOf,
  nextVersion,
  releasesIn,
} from "../../scripts/lib/version.mjs";
import { buildInfo, commitUrl, isNewBuild, parseBuildInfo, releaseUrl, shortSha, versionLabel } from "@/lib/version";

const zeroOne = { major: 0, minor: 1 };
const SHA = "a1e4cda0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6";

describe("next release", () => {
  it("starts a major.minor at patch 0", () => {
    expect(nextVersion([], zeroOne)).toBe("0.1.0");
    expect(nextVersion(["v0.0.7", "v1.0.0"], zeroOne)).toBe("0.1.0");
  });

  it("goes one past the highest patch of the same major.minor, numerically", () => {
    expect(nextVersion(["v0.1.0", "v0.1.1"], zeroOne)).toBe("0.1.2");
    expect(nextVersion(["v0.1.9", "v0.1.10", "v0.1.2"], zeroOne)).toBe("0.1.11");
    expect(nextVersion(["v0.1.4", "v0.2.0", "v0.2.1"], { major: 0, minor: 2 })).toBe("0.2.2");
  });

  it("ignores tags that aren't releases", () => {
    expect(releasesIn(["v0.1", "latest", "0.1.5", "v0.1.3-rc.1", "v0.1.3"])).toEqual([
      { major: 0, minor: 1, patch: 3 },
    ]);
    expect(nextVersion(["v0.1.3-rc.1", "0.1.8", "release-0.1.9"], zeroOne)).toBe("0.1.0");
  });

  it("reads major.minor from package.json and rejects anything else", () => {
    expect(majorMinorOf("0.1.0")).toEqual(zeroOne);
    expect(majorMinorOf("2.13.0")).toEqual({ major: 2, minor: 13 });
    expect(() => majorMinorOf("0.1")).toThrow(/package.json/);
    expect(() => majorMinorOf(undefined)).toThrow(/package.json/);
  });

  it("finds the highest release across major.minor", () => {
    expect(highestRelease(["v0.1.12", "v0.2.0", "v0.1.3"])).toBe("0.2.0");
    expect(highestRelease(["nightly"])).toBeUndefined();
  });
});

describe("version of a build", () => {
  it("is the release tagged on the commit", () => {
    expect(buildVersion({ headTags: ["v0.1.3"], allTags: ["v0.1.3", "v0.1.2"], majorMinor: zeroOne })).toBe("0.1.3");
  });

  it("is the next patch with -dev for untagged work, local changes and next dev", () => {
    const allTags = ["v0.1.0", "v0.1.1"];
    expect(buildVersion({ allTags, majorMinor: zeroOne })).toBe("0.1.2-dev");
    expect(buildVersion({ headTags: ["v0.1.1"], allTags, majorMinor: zeroOne, dev: true })).toBe("0.1.2-dev");
    // A deliberate minor bump starts over at patch 0.
    expect(buildVersion({ allTags, majorMinor: { major: 0, minor: 2 } })).toBe("0.2.0-dev");
  });

  it("is X.Y.x-dev when the tags aren't known", () => {
    expect(buildVersion({ majorMinor: zeroOne })).toBe("0.1.x-dev");
  });

  it("accepts passed-in versions with or without the v, and SHAs", () => {
    expect(cleanVersion("v0.1.3")).toBe("0.1.3");
    expect(cleanVersion(" 0.1.4-dev ")).toBe("0.1.4-dev");
    expect(cleanVersion("undefined")).toBeUndefined();
    expect(cleanVersion("")).toBeUndefined();
    expect(cleanSha(SHA.toUpperCase())).toBe(SHA);
    expect(cleanSha("HEAD")).toBeUndefined();
  });
});

describe("version label", () => {
  it("shows the version with a v", () => {
    expect(versionLabel("0.1.3")).toBe("v0.1.3");
    expect(versionLabel("0.1.4-dev")).toBe("v0.1.4-dev");
    expect(versionLabel("0.1.x-dev")).toBe("v0.1.x-dev");
  });

  it("never shows undefined: missing or malformed values fall back to dev and no commit", () => {
    for (const version of [undefined, "", "undefined", "latest", "v1"]) {
      const info = buildInfo({ version, commit: "undefined", builtAt: "undefined" });
      expect(info).toEqual({ version: "dev", commit: null, builtAt: null });
      expect(versionLabel(info.version)).toBe("dev");
    }
  });

  it("keeps good values, normalized", () => {
    expect(buildInfo({ version: "v0.1.3", commit: SHA.toUpperCase(), builtAt: "2026-12-28T15:41:00Z" })).toEqual({
      version: "0.1.3",
      commit: SHA,
      builtAt: "2026-12-28T15:41:00.000Z",
    });
  });

  it("links the short SHA to the commit, and released versions to their release", () => {
    expect(shortSha(SHA)).toBe("a1e4cda");
    expect(commitUrl(SHA)).toBe(`https://github.com/li-leyang/sports-insight/commit/${SHA}`);
    expect(releaseUrl("0.1.3")).toBe("https://github.com/li-leyang/sports-insight/releases/tag/v0.1.3");
    expect(releaseUrl("0.1.4-dev")).toBeNull();
  });
});

describe("new deploy", () => {
  const page = buildInfo({ version: "0.1.3", commit: SHA });

  it("is a different version", () => {
    expect(isNewBuild(page, buildInfo({ version: "0.1.4", commit: "b".repeat(40) }))).toBe(true);
    // A rollback is a change too.
    expect(isNewBuild(page, buildInfo({ version: "0.1.2" }))).toBe(true);
  });

  it("is the same version from another commit, but only when both commits are known", () => {
    expect(isNewBuild(page, buildInfo({ version: "0.1.3", commit: "b".repeat(40) }))).toBe(true);
    expect(isNewBuild(page, buildInfo({ version: "0.1.3", commit: SHA }))).toBe(false);
    expect(isNewBuild(page, buildInfo({ version: "0.1.3" }))).toBe(false);
  });

  it("is never claimed from an unknown version", () => {
    expect(isNewBuild(page, buildInfo({}))).toBe(false);
    expect(isNewBuild(buildInfo({}), page)).toBe(false);
  });

  it("reads only real /api/version answers", () => {
    expect(parseBuildInfo({ version: "0.1.4", commit: SHA, builtAt: null })).toEqual({
      version: "0.1.4",
      commit: SHA,
      builtAt: null,
    });
    expect(parseBuildInfo("<html>")).toBeUndefined();
    expect(parseBuildInfo({ error: "Not found" })).toBeUndefined();
  });
});

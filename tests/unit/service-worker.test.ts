import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { describe, expect, it } from "vitest";

/** Loads the worker as browsers do, a plain script, with just enough of a worker's globals to define it. */
function loadWorker() {
  const source = readFileSync(new URL("../../src/features/pwa/service-worker.js", import.meta.url), "utf8");
  const listeners: Record<string, unknown> = {};
  const context = createContext({
    URL,
    self: {
      location: { origin: "https://app.test" },
      addEventListener: (type: string, listener: unknown) => (listeners[type] = listener),
    },
  });
  runInContext(source, context);
  return {
    listeners,
    strategyFor: context.strategyFor as (request: unknown, origin: string) => string,
    localeFor: context.localeFor as (pathname: string, saved?: string) => string,
    staticAssetsIn: context.staticAssetsIn as (html: string) => string[],
  };
}

const worker = loadWorker();

function request(path: string, init: { method?: string; mode?: string; headers?: Record<string, string> } = {}) {
  return {
    url: path.startsWith("http") ? path : `https://app.test${path}`,
    method: init.method ?? "GET",
    mode: init.mode ?? "cors",
    headers: new Headers(init.headers),
  };
}

describe("service worker routing", () => {
  it("serves hashed build files from the cache", () => {
    expect(worker.strategyFor(request("/_next/static/chunks/0a1b2c.js"), "https://app.test")).toBe("static");
    expect(worker.strategyFor(request("/_next/static/media/font.p.woff2"), "https://app.test")).toBe("static");
  });

  it("loads pages from the network, with the offline page as the fallback", () => {
    expect(worker.strategyFor(request("/en/calendar", { mode: "navigate" }), "https://app.test")).toBe("page");
    expect(worker.strategyFor(request("/", { mode: "navigate" }), "https://app.test")).toBe("page");
  });

  it.each([
    ["page data for in-app navigation", request("/en/calendar?_rsc=1x2y", { headers: { rsc: "1" } })],
    ["API data", request("/api/scoreboard")],
    ["a server action", request("/en/calendar", { method: "POST", headers: { "next-action": "abc" } })],
    ["a server action's GET", request("/en", { headers: { "next-action": "abc" } })],
    ["the sign-in page's data", request("/en/login?_rsc=1", { headers: { rsc: "1" } })],
    ["Supabase", request("https://project.supabase.co/auth/v1/token?grant_type=refresh_token")],
    ["Supabase, even for a build file path", request("https://project.supabase.co/_next/static/x.js")],
    ["ESPN images", request("https://a.espncdn.com/i/teamlogos/nba/500/lal.png")],
    ["a sign-out", request("/en/auth/signout", { method: "POST" })],
    ["a partial download", request("/_next/static/media/video.mp4", { headers: { range: "bytes=0-" } })],
    ["the manifest", request("/en/manifest.webmanifest")],
  ])("leaves %s alone", (_name, req) => {
    expect(worker.strategyFor(req, "https://app.test")).toBe("network");
  });

  it("never answers for the sign-in pages from a cache (they are always fetched)", () => {
    // Navigations go to the network; only a failed one gets the offline page, and nothing is stored.
    expect(worker.strategyFor(request("/en/login", { mode: "navigate" }), "https://app.test")).toBe("page");
    expect(worker.strategyFor(request("/zh/auth/callback?code=1", { mode: "navigate" }), "https://app.test")).toBe(
      "page",
    );
  });

  it("listens for install, activate, fetch and messages", () => {
    expect(Object.keys(worker.listeners).sort()).toEqual(["activate", "fetch", "install", "message"]);
  });
});

describe("offline page language", () => {
  it.each([
    ["/zh/teams/9", undefined, "zh"],
    ["/en", "zh", "en"],
    ["/", "zh", "zh"],
    ["/calendar", undefined, "en"],
    ["/calendar", "fr", "en"],
  ])("%s (saved %s) -> %s", (pathname, saved, expected) => {
    expect(worker.localeFor(pathname, saved)).toBe(expected);
  });
});

describe("offline page build files", () => {
  it("finds each script, style and font once", () => {
    const html = `<link rel="stylesheet" href="/_next/static/chunks/a1.css"/><script src="/_next/static/chunks/b2.js" async=""></script>
      <link rel="preload" href="/_next/static/media/f.p.woff2" as="font"/><script src="/_next/static/chunks/b2.js"></script>
      <script>self.__next_f.push([1,"9:I[\\"/_next/static/chunks/c3.js\\"]"])</script>`;
    expect(worker.staticAssetsIn(html)).toEqual([
      "/_next/static/chunks/a1.css",
      "/_next/static/chunks/b2.js",
      "/_next/static/media/f.p.woff2",
      "/_next/static/chunks/c3.js",
    ]);
  });
});

import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { PAGES_CACHE_PREFIX } from "@/features/pwa/offline-worker";

/** Loads the worker as browsers do, a plain script, with just enough of a worker's globals to define it. */
function loadWorker() {
  const source = readFileSync(new URL("../../src/features/pwa/service-worker.js", import.meta.url), "utf8");
  const listeners: Record<string, (event: unknown) => void> = {};
  const self: Record<string, unknown> = {
    location: { origin: "https://app.test" },
    addEventListener: (type: string, listener: (event: unknown) => void) => (listeners[type] = listener),
  };
  const context = createContext({ URL, self });
  runInContext(source, context);
  return {
    listeners,
    self,
    strategyFor: context.strategyFor as (request: unknown, origin: string) => string,
    localeFor: context.localeFor as (pathname: string, saved?: string) => string,
    staticAssetsIn: context.staticAssetsIn as (html: string) => string[],
    pageKey: context.pageKey as (href: string, origin: string) => string | null,
    isPage: context.isPage as (pathname: string, page: string) => boolean,
    planEviction: context.planEviction as (meta: Meta, now: number, limits: Limits, build: string) => Plan,
    gamesToRefresh: context.gamesToRefresh as (meta: Meta, now: number, build: string, after: number) => string[],
    pickFromSrcset: context.pickFromSrcset as (srcset: string, sizes: string | undefined, dpr: number) => string,
    imagesIn: context.imagesIn as (html: string, dpr: number) => string[],
    imageIdentity: context.imageIdentity as (href: string) => string,
    markSaved: context.markSaved as (html: string, savedAt: string) => string,
    constants: runInContext("({ PAGES_PREFIX, LIMITS })", context) as { PAGES_PREFIX: string; LIMITS: Limits },
  };
}

interface Page {
  savedAt: number;
  build: string;
  bytes: number;
  visitedAt: number;
}
interface Game {
  label: string;
  tipOff: number;
  urls: string[];
  savedAt: number;
  complete: boolean;
}
interface Meta {
  pages: Record<string, Page>;
  games: Record<string, Game>;
}
interface Limits {
  games: number;
  recent: number;
  bytes: number;
  gameKeepMs: number;
  recentKeepMs: number;
}
interface Plan {
  meta: Meta;
  drop: string[];
}

const worker = loadWorker();

function request(
  path: string,
  init: { method?: string; mode?: string; headers?: Record<string, string>; destination?: string } = {},
) {
  return {
    url: path.startsWith("http") ? path : `https://app.test${path}`,
    method: init.method ?? "GET",
    mode: init.mode ?? "cors",
    destination: init.destination ?? "",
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

  it("watches a page's in-app navigation data, so a hanging network can fall back to her kept copy", () => {
    const data = request("/en/calendar?_rsc=1x2y", { headers: { rsc: "1" } });
    expect(worker.strategyFor(data, "https://app.test")).toBe("data");
  });

  it("passes server actions through, to save her kept copy again or wipe it when she is signed out", () => {
    const action = request("/en/calendar", { method: "POST", headers: { "next-action": "abc" } });
    expect(worker.strategyFor(action, "https://app.test")).toBe("action");
  });

  it("wipes kept pages on the sign-out route, in either language", () => {
    expect(
      worker.strategyFor(request("/zh/auth/signout?reason=notAllowed", { mode: "navigate" }), "https://app.test"),
    ).toBe("signout");
    expect(worker.strategyFor(request("/en/auth/signout/", { mode: "navigate" }), "https://app.test")).toBe("signout");
  });

  it("keeps ESPN's images, and only as images", () => {
    const logo = "https://a.espncdn.com/combiner/i?img=%2Fi%2Fteamlogos%2Fnba%2F500%2Flal.png&w=64";
    expect(worker.strategyFor(request(logo, { destination: "image" }), "https://app.test")).toBe("image");
    expect(worker.strategyFor(request(logo), "https://app.test")).toBe("network");
    expect(worker.strategyFor(request("https://evil.test/x.png", { destination: "image" }), "https://app.test")).toBe(
      "network",
    );
  });

  it.each([
    ["a prefetch", request("/en/calendar?_rsc=1", { headers: { rsc: "1", "next-router-prefetch": "1" } })],
    [
      "a segment prefetch",
      request("/en/calendar?_rsc=1", { headers: { rsc: "1", "next-router-segment-prefetch": "/_tree" } }),
    ],
    ["API data", request("/api/scoreboard")],
    ["an API write", request("/api/games/1/postgame/generate", { method: "POST" })],
    ["a server action's GET", request("/en", { headers: { "next-action": "abc" } })],
    ["the sign-in page's data", request("/en/login?_rsc=1", { headers: { rsc: "1" } })],
    ["Supabase", request("https://project.supabase.co/auth/v1/token?grant_type=refresh_token")],
    ["Supabase, even for a build file path", request("https://project.supabase.co/_next/static/x.js")],
    ["ESPN images that aren't shown as images", request("https://a.espncdn.com/i/teamlogos/nba/500/lal.png")],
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

  it("listens for install, activate, fetch, messages, pushes and notification taps", () => {
    expect(Object.keys(worker.listeners).sort()).toEqual([
      "activate",
      "fetch",
      "install",
      "message",
      "notificationclick",
      "push",
    ]);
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

/** Fires one of the worker's events and waits for what it hands to waitUntil. */
async function fire(type: string, event: Record<string, unknown>) {
  let pending: Promise<unknown> = Promise.resolve();
  worker.listeners[type]({ ...event, waitUntil: (p: Promise<unknown>) => (pending = p) });
  await pending;
}

function showsNotifications() {
  const shown: { title: string; options: Record<string, unknown> }[] = [];
  worker.self.registration = {
    showNotification: async (title: string, options: Record<string, unknown>) => void shown.push({ title, options }),
  };
  return shown;
}

describe("push notifications", () => {
  const data = (value: unknown) => ({
    json: () => (typeof value === "string" ? JSON.parse(value) : value),
    text: () => String(value),
  });

  it("shows the brief's notification, opening its page", async () => {
    const shown = showsNotifications();
    const payload = {
      title: "Official: trade",
      body: "Kuminga to the Hawks\nVia ESPN",
      url: "/en/news#s-1",
      tag: "story:1",
    };
    await fire("push", { data: data(payload) });
    expect(shown).toHaveLength(1);
    expect(shown[0].title).toBe("Official: trade");
    expect(shown[0].options).toMatchObject({ body: payload.body, tag: "story:1", data: { url: "/en/news#s-1" } });
  });

  it("still shows something for a push that isn't JSON, and never a link off the site", async () => {
    const shown = showsNotifications();
    await fire("push", { data: data("not json {") });
    await fire("push", { data: data({ title: "Hi", url: "https://evil.test/" }) });
    await fire("push", { data: null });
    expect(shown.map((n) => n.title)).toEqual(["NBA Journalist Insight", "Hi", "NBA Journalist Insight"]);
    expect(shown[0].options.body).toBe("not json {");
    expect(shown.map((n) => (n.options.data as { url: string }).url)).toEqual(["/", "/", "/"]);
  });

  function tap(url: unknown, windows: { url: string }[]) {
    const calls: string[] = [];
    const clients = windows.map((w) => ({
      url: w.url,
      focus: async () => void calls.push(`focus ${w.url}`),
      navigate: async (to: string) => void calls.push(`navigate ${to}`),
    }));
    worker.self.clients = {
      matchAll: async () => clients,
      openWindow: async (to: string) => void calls.push(`open ${to}`),
    };
    let closed = false;
    const notification = { data: { url }, close: () => (closed = true) };
    return { calls, done: fire("notificationclick", { notification }).then(() => closed) };
  }

  it("opens the story in the app's open window", async () => {
    const { calls, done } = tap("/zh/news#s-9", [{ url: "https://other.test/" }, { url: "https://app.test/zh" }]);
    expect(await done).toBe(true);
    expect(calls).toEqual(["focus https://app.test/zh", "navigate https://app.test/zh/news#s-9"]);
  });

  it("opens a new window when the app isn't open, and Today for a link off the site", async () => {
    const first = tap("/en/news#s-2", []);
    await first.done;
    expect(first.calls).toEqual(["open https://app.test/en/news#s-2"]);
    const second = tap("//evil.test/x", []);
    await second.done;
    expect(second.calls).toEqual(["open https://app.test/"]);
  });
});

describe("kept page keys", () => {
  const key = (href: string) => worker.pageKey(href, "https://app.test");

  it("is the path and sorted query, without Next.js's _rsc marker or a trailing slash", () => {
    expect(key("https://app.test/zh/prep?game=1&_rsc=abc")).toBe("/zh/prep?game=1");
    expect(key("/en/players/3112335/?part=regular&last=10")).toBe("/en/players/3112335?last=10&part=regular");
    expect(key("/zh")).toBe("/zh");
    expect(key("/zh/?_rsc=1")).toBe("/zh");
    expect(key("/zh/games/401/postgame#picks")).toBe("/zh/games/401/postgame");
  });

  it.each([
    ["the sign-in page", "/en/login?next=%2Fen"],
    ["the emailed link's landing", "/zh/auth/callback?code=1"],
    ["the sign-out route", "/zh/auth/signout"],
    ["the offline page", "/en/offline"],
    ["the privacy policy", "/zh/privacy"],
    ["the terms", "/en/terms"],
    ["an API route", "/api/games/1/postgame"],
    ["a build file", "/_next/static/chunks/a.js"],
    ["the manifest", "/zh/manifest.webmanifest"],
    ["a page without a language", "/calendar"],
    ["another site", "https://evil.test/zh/prep"],
  ])("never keeps %s", (_name, href) => {
    expect(key(href)).toBeNull();
  });

  it("tells the sign-in page and sign-out route in either language", () => {
    expect(worker.isPage("/zh/login", "login")).toBe(true);
    expect(worker.isPage("/en/login/", "login")).toBe(true);
    expect(worker.isPage("/fr/login", "login")).toBe(false);
    expect(worker.isPage("/en/login/help", "login")).toBe(false);
    expect(worker.isPage("/en/auth/signout", "auth/signout")).toBe(true);
  });

  it("uses the same cache prefix as the page that wipes it on sign-out", () => {
    expect(worker.constants.PAGES_PREFIX).toBe(PAGES_CACHE_PREFIX);
  });
});

describe("what stays offline", () => {
  const DAY = 86_400_000;
  const now = Date.parse("2027-01-02T12:00:00Z");
  const limits = { games: 3, recent: 2, bytes: 1000, gameKeepMs: 2 * DAY, recentKeepMs: 7 * DAY };
  const page = (over: Partial<Page> = {}): Page => ({ savedAt: now, build: "v2", bytes: 10, visitedAt: 0, ...over });
  const game = (urls: string[], over: Partial<Game> = {}): Game => ({
    label: "LAL @ BOS",
    tipOff: now + DAY,
    urls,
    savedAt: now,
    complete: true,
    ...over,
  });

  it("keeps the real limits bounded", () => {
    expect(worker.constants.LIMITS).toMatchObject({ games: 3, recent: 40, bytes: 60 * 1024 * 1024 });
  });

  it("keeps a saved game's pages, and lets a game two days past its tip-off go", () => {
    const meta: Meta = {
      pages: { "/zh/prep": page(), "/zh/teams/1": page(), "/zh/teams/2": page() },
      games: {
        next: game(["/zh/prep", "/zh/teams/1"]),
        old: game(["/zh/teams/2"], { tipOff: now - 3 * DAY }),
      },
    };
    const plan = worker.planEviction(meta, now, limits, "v2");
    expect(Object.keys(plan.meta.games)).toEqual(["next"]);
    expect(Object.keys(plan.meta.pages).sort()).toEqual(["/zh/prep", "/zh/teams/1"]);
    expect(plan.drop).toEqual(["/zh/teams/2"]);
  });

  it("keeps the three games saved last", () => {
    const games = Object.fromEntries(
      [1, 2, 3, 4].map((n) => [`g${n}`, game([`/zh/games/${n}`], { savedAt: now - n * 1000 })]),
    );
    const pages = Object.fromEntries([1, 2, 3, 4].map((n) => [`/zh/games/${n}`, page()]));
    const plan = worker.planEviction({ pages, games }, now, limits, "v2");
    expect(Object.keys(plan.meta.games)).toEqual(["g1", "g2", "g3"]);
    expect(plan.drop).toEqual(["/zh/games/4"]);
  });

  it("keeps pages she opened lately: this deploy's, from the last week, the latest first", () => {
    const meta: Meta = {
      pages: {
        "/zh/a": page({ visitedAt: now - 1000 }),
        "/zh/b": page({ visitedAt: now - 2000 }),
        "/zh/c": page({ visitedAt: now - 3000 }),
        "/zh/old-deploy": page({ visitedAt: now, build: "v1" }),
        "/zh/last-month": page({ visitedAt: now - 30 * DAY }),
        "/zh/never-opened": page(),
      },
      games: {},
    };
    const plan = worker.planEviction(meta, now, limits, "v2");
    expect(Object.keys(plan.meta.pages).sort()).toEqual(["/zh/a", "/zh/b"]);
    expect(plan.drop.sort()).toEqual(["/zh/c", "/zh/last-month", "/zh/never-opened", "/zh/old-deploy"]);
  });

  it("keeps a saved game's pages from an older deploy, until it is saved again", () => {
    const meta: Meta = { pages: { "/zh/prep": page({ build: "v1" }) }, games: { g: game(["/zh/prep"]) } };
    expect(worker.planEviction(meta, now, limits, "v2").drop).toEqual([]);
  });

  it("over the size budget, lets opened pages go first, then the oldest games, never the last one", () => {
    const meta: Meta = {
      pages: {
        "/zh/recent": page({ visitedAt: now, bytes: 300 }),
        "/zh/games/new": page({ bytes: 500 }),
        "/zh/games/old": page({ bytes: 400 }),
      },
      games: {
        new: game(["/zh/games/new"], { savedAt: now }),
        old: game(["/zh/games/old"], { savedAt: now - 1000 }),
      },
    };
    const plan = worker.planEviction(meta, now, { ...limits, bytes: 950 }, "v2");
    expect(plan.drop).toEqual(["/zh/recent"]);
    const tight = worker.planEviction(meta, now, { ...limits, bytes: 450 }, "v2");
    expect(Object.keys(tight.meta.games)).toEqual(["new"]);
    expect(tight.drop.sort()).toEqual(["/zh/games/old", "/zh/recent"]);
    // One game bigger than the budget still stays.
    const one = worker.planEviction(meta, now, { ...limits, bytes: 10 }, "v2");
    expect(Object.keys(one.meta.games)).toEqual(["new"]);
  });

  it("shares a page two games keep until neither does", () => {
    const meta: Meta = {
      pages: { "/zh": page(), "/zh/games/1": page(), "/zh/games/2": page() },
      games: {
        one: game(["/zh", "/zh/games/1"], { savedAt: now }),
        two: game(["/zh", "/zh/games/2"], { savedAt: now - 1, tipOff: now - 3 * DAY }),
      },
    };
    expect(worker.planEviction(meta, now, limits, "v2").drop).toEqual(["/zh/games/2"]);
  });
});

describe("saving again", () => {
  const HOUR = 3_600_000;
  const now = Date.parse("2027-01-02T12:00:00Z");
  const meta = (game: Partial<Game>, build = "v2"): Meta => ({
    pages: { "/zh/prep": { savedAt: now, build, bytes: 1, visitedAt: 0 } },
    games: { g: { label: "", tipOff: now + 5 * HOUR, urls: ["/zh/prep"], savedAt: now, complete: true, ...game } },
  });

  it("saves a game kept from an older deploy again, so its app shell is this deploy's", () => {
    expect(worker.gamesToRefresh(meta({}, "v1"), now, "v2", 3 * HOUR)).toEqual(["g"]);
    expect(worker.gamesToRefresh(meta({ tipOff: now - 30 * HOUR }, "v1"), now, "v2", 3 * HOUR)).toEqual(["g"]);
  });

  it("saves a game still ahead again once its copy is hours old, and leaves a fresh one", () => {
    expect(worker.gamesToRefresh(meta({ savedAt: now - 4 * HOUR }), now, "v2", 3 * HOUR)).toEqual(["g"]);
    expect(worker.gamesToRefresh(meta({ savedAt: now - HOUR }), now, "v2", 3 * HOUR)).toEqual([]);
    // Long over: what was saved stays as it is.
    expect(
      worker.gamesToRefresh(meta({ savedAt: now - 9 * HOUR, tipOff: now - 8 * HOUR }), now, "v2", 3 * HOUR),
    ).toEqual([]);
  });

  it("tries a game that didn't save in full again, not at once", () => {
    expect(worker.gamesToRefresh(meta({ complete: false, savedAt: now - 60_000 }), now, "v2", 3 * HOUR)).toEqual([]);
    expect(worker.gamesToRefresh(meta({ complete: false, savedAt: now - HOUR }), now, "v2", 3 * HOUR)).toEqual(["g"]);
  });
});

describe("images kept with a page", () => {
  it("picks the size this phone loads from a srcset", () => {
    const widths =
      "https://a.espncdn.com/x?w=32 32w, https://a.espncdn.com/x?w=48 48w, https://a.espncdn.com/x?w=96 96w, https://a.espncdn.com/x?w=128 128w";
    expect(worker.pickFromSrcset(widths, "36px", 3)).toBe("https://a.espncdn.com/x?w=128");
    expect(worker.pickFromSrcset(widths, "36px", 1)).toBe("https://a.espncdn.com/x?w=48");
    expect(worker.pickFromSrcset(widths, "384px", 3)).toBe("https://a.espncdn.com/x?w=128");
    const densities = "https://a.espncdn.com/y?w=64 1x, https://a.espncdn.com/y?w=128 2x";
    expect(worker.pickFromSrcset(densities, undefined, 3)).toBe("https://a.espncdn.com/y?w=128");
    expect(worker.pickFromSrcset(densities, undefined, 1)).toBe("https://a.espncdn.com/y?w=64");
  });

  it("finds ESPN's images in a page, once each, and no others", () => {
    const html = `<img alt="" srcSet="https://a.espncdn.com/combiner/i?img=%2Fi%2Fh.png&amp;w=48 1x, https://a.espncdn.com/combiner/i?img=%2Fi%2Fh.png&amp;w=96 2x" src="https://a.espncdn.com/combiner/i?img=%2Fi%2Fh.png&amp;w=96"/>
      <img src="https://a.espncdn.com/i/teamlogos/nba/500/lal.png" alt="Lakers"><img src="/icons/icon-192.png">
      <img src="https://a.espncdn.com/i/teamlogos/nba/500/lal.png" alt="Lakers">`;
    expect(worker.imagesIn(html, 2)).toEqual([
      "https://a.espncdn.com/combiner/i?img=%2Fi%2Fh.png&w=96",
      "https://a.espncdn.com/i/teamlogos/nba/500/lal.png",
    ]);
  });

  it("knows an image at any size, for a copy at another size offline", () => {
    const a = "https://a.espncdn.com/combiner/i?img=%2Fi%2Fheadshots%2Fnba%2Fplayers%2Ffull%2F1.png&w=96";
    const b = "https://a.espncdn.com/combiner/i?img=%2Fi%2Fheadshots%2Fnba%2Fplayers%2Ffull%2F1.png&w=384";
    expect(worker.imageIdentity(a)).toBe(worker.imageIdentity(b));
    expect(worker.imageIdentity("https://a.espncdn.com/i/teamlogos/nba/500/lal.png")).toBe(
      "/i/teamlogos/nba/500/lal.png",
    );
  });
});

describe("a kept page as shown", () => {
  it("carries when it was saved on <html>, for its offline banner", () => {
    const html = '<!DOCTYPE html><html lang="zh-CN" data-theme="dark"><head></head><body><p>html</p></body></html>';
    expect(worker.markSaved(html, "2027-01-02T06:05:00.000Z")).toBe(
      '<!DOCTYPE html><html data-offline-saved="2027-01-02T06:05:00.000Z" lang="zh-CN" data-theme="dark"><head></head><body><p>html</p></body></html>',
    );
  });
});

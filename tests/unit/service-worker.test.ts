import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { describe, expect, it } from "vitest";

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

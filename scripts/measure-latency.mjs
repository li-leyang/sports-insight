#!/usr/bin/env node
/**
 * Measures how fast every page loads for a signed-in user, on desktop and phone.
 *
 *   node scripts/measure-latency.mjs --base https://sports-insight-delta.vercel.app --label prod
 *
 * It signs in on the sign-in page with an existing account you name in MEASURE_EMAIL and MEASURE_PASSWORD
 * (never a test account: those exist only on a local Supabase, tests/e2e/local-only.ts), then opens each page in a fresh browser context and reads the Navigation Timing and Paint APIs:
 * TTFB, server response time (request start to first byte), FCP (the static shell's first paint), LCP,
 * full load (load event end), "content ready" (the first frame with no loading skeleton left in the main
 * area), layout shift (CLS), and from the DevTools protocol the bytes transferred (all, JavaScript, HTML).
 * The phone runs on a throttled network and CPU (DevTools' "Fast 4G" and a 4x slowdown; `--phone-throttle
 * none` turns it off); desktop runs unthrottled.
 * The first pass ("cold") opens each page once, before anything else in the run warms it;
 * after a new deploy or a long idle that is the cold start a user sees.
 * Then it loads each page --runs more times ("warm") and keeps the median.
 * `--nav` also times client-side navigation: from Today, a click on each tab in the sidebar (desktop) or the
 * tab bar (phone), to the tab's first frame and to its content being filled in; `--hover <ms>` rests the pointer
 * on the tab that long before the click, as a reader's does.
 * Against a local server started with scripts/lib/fetch-log.mjs, `--fetch-log <file>` adds the server's own
 * requests during each load: how many (ESPN, Supabase), the slowest, and the bytes read.
 * Raw numbers go to --out (default /tmp/perf/<label>.json).
 *
 * Options: --viewports desktop,phone  --runs 5  --cold-viewport desktop|phone|none  --routes /en,/en/calendar
 *          --nav  --nav-runs 3  --fetch-log /tmp/perf/fetches.jsonl  --phone-throttle fast4g|none  --pause 0 (ms between loads)
 *          --hover 0 (ms on a tab before clicking it)
 *
 * To print one run as Markdown tables: node scripts/measure-latency.mjs --table run.json
 * To compare two runs as Markdown tables: node scripts/measure-latency.mjs --compare before.json after.json
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { chromium, devices } from "@playwright/test";

/** A finished game for the game page (Thunder at Rockets, December 27, 2026). */
const GAME_ID = "401910195";

/** Every tab in the sidebar and phone tab bar (src/components/layout/nav-items.ts), plus the profile and detail pages. */
const ROUTES = [
  ["Today", "/en"],
  ["Calendar", "/en/calendar"],
  ["Players & Teams", "/en/explore"],
  ["Rankings", "/en/rankings"],
  ["Records (players)", "/en/records"],
  ["Records (teams)", "/en/records?view=teams"],
  ["Transactions", "/en/transactions"],
  ["Salaries", "/en/salaries"],
  ["Trending", "/en/trending"],
  ["Trips", "/en/trips"],
  ["Glossary", "/en/glossary"],
  ["Social", "/en/social"],
  ["Profile", "/en/profile"],
  ["Team (Lakers)", "/en/teams/13"],
  ["Player (LeBron James)", "/en/players/1966"],
  ["Game (OKC at HOU)", `/en/games/${GAME_ID}`],
];

/** The same devices as playwright.config.ts. */
const VIEWPORTS = {
  desktop: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
  phone: { ...devices["iPhone 15"] },
};

/** DevTools' "Fast 4G" preset (with its latency and throughput factors) and a 4x slower CPU. */
const THROTTLE = {
  fast4g: {
    network: {
      offline: false,
      latency: 60 * 2.75,
      downloadThroughput: (9e6 / 8) * 0.9,
      uploadThroughput: (1.5e6 / 8) * 0.9,
    },
    cpu: 4,
  },
};

function parseArgs(argv) {
  const args = {
    runs: 5,
    viewports: "desktop,phone",
    coldViewport: "desktop",
    navRuns: 3,
    phoneThrottle: "fast4g",
    pause: 0,
    hover: 0,
  };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, "").replace(/-(\w)/g, (_, c) => c.toUpperCase());
    const value = argv[i + 1];
    if (value === undefined || value.startsWith("--")) args[key] = true;
    else {
      args[key] = value;
      i++;
    }
  }
  if (!args.base) throw new Error("Pass --base <url>, for example --base http://localhost:3500");
  args.base = args.base.replace(/\/$/, "");
  args.label ??= new URL(args.base).host;
  args.out ??= `/tmp/perf/${args.label}.json`;
  args.runs = Number(args.runs);
  args.navRuns = Number(args.navRuns);
  args.pause = Number(args.pause);
  args.hover = Number(args.hover);
  return args;
}

/**
 * Signs in on `base`'s sign-in page with MEASURE_EMAIL and MEASURE_PASSWORD, like a reader, and returns the
 * saved session. The password is only typed into the page, never printed.
 */
async function signIn(base, label) {
  const email = process.env.MEASURE_EMAIL;
  const password = process.env.MEASURE_PASSWORD;
  if (!email || !password) throw new Error("Set MEASURE_EMAIL and MEASURE_PASSWORD to an account that may sign in");
  const browser = await chromium.launch();
  const context = await browser.newContext({ proxy });
  const page = await context.newPage();
  await page.goto(`${base}/en/login`);
  await page.getByLabel("Email", { exact: true }).filter({ visible: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).filter({ visible: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .waitForURL((url) => url.pathname === "/en", { timeout: 30_000 })
    .catch(() => {
      throw new Error(`Couldn't sign in as ${email} on ${base}`);
    });
  const state = `/tmp/perf/auth-${label}.json`;
  mkdirSync(dirname(state), { recursive: true });
  await context.storageState({ path: state });
  await browser.close();
  return state;
}

/**
 * Runs in the page before any of its scripts and notes the first frame in which the page is filled in:
 * the main area is there and none of its loading skeletons (src/components/ui/skeleton.tsx) are left.
 * The shell can arrive at once while the data streams in later, so this is when the user sees the page.
 * `window.__watchReady(path)` starts over for a client-side navigation to `path`, also noting its first frame.
 */
function watchContentReady() {
  // Layout shift as the page streams in (CLS, summed over the load; no input happens during it).
  window.__cls = 0;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value;
  }).observe({ type: "layout-shift", buffered: true });
  window.__watchReady = (path) => {
    window.__contentReady = null;
    window.__shell = null;
    const tick = () => {
      const main = document.querySelector("main");
      const there = !path || location.pathname + location.search === path;
      if (there && window.__shell == null && main?.childElementCount) window.__shell = performance.now();
      if (there && main && main.childElementCount && !main.querySelector("div.animate-pulse")) {
        window.__contentReady = performance.now();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  window.__watchReady();
}

/** Runs in the page once it has loaded; waits for the content, then a beat so LCP from late content is recorded. */
async function readTimings() {
  const deadline = performance.now() + 20_000;
  while (window.__contentReady == null && performance.now() < deadline) await new Promise((r) => setTimeout(r, 50));
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const lcp = await new Promise((resolve) => {
    let last = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) last = entry.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    setTimeout(() => resolve(last), 100);
  });
  const nav = performance.getEntriesByType("navigation")[0];
  const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null;
  return {
    ttfb: nav.responseStart,
    server: nav.responseStart - nav.requestStart,
    fcp,
    lcp: lcp || null,
    domContentLoaded: nav.domContentLoadedEventEnd,
    contentReady: window.__contentReady ?? null,
    cls: window.__cls,
    load: nav.loadEventEnd,
  };
}

/** Counts bytes on the wire by resource type from the DevTools protocol (every origin, unlike Resource Timing). */
async function trackBytes(cdp) {
  const types = new Map();
  const totals = { totalBytes: 0, scriptBytes: 0, htmlBytes: 0, imageBytes: 0, fetchBytes: 0, requests: 0 };
  cdp.on("Network.responseReceived", (e) => types.set(e.requestId, e.type));
  cdp.on("Network.loadingFinished", (e) => {
    const type = types.get(e.requestId);
    totals.requests++;
    totals.totalBytes += e.encodedDataLength;
    if (type === "Script") totals.scriptBytes += e.encodedDataLength;
    if (type === "Document") totals.htmlBytes += e.encodedDataLength;
    if (type === "Image") totals.imageBytes += e.encodedDataLength;
    if (type === "Fetch" || type === "XHR") totals.fetchBytes += e.encodedDataLength;
  });
  await cdp.send("Network.enable");
  return totals;
}

async function newContext(browser, { state, viewport, throttle }) {
  const context = await browser.newContext({ ...VIEWPORTS[viewport], storageState: state, proxy });
  await context.addInitScript(watchContentReady);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const bytes = await trackBytes(cdp);
  const settings = viewport === "phone" ? THROTTLE[throttle] : undefined;
  if (settings) {
    await cdp.send("Network.emulateNetworkConditions", settings.network);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: settings.cpu });
  }
  return { context, page, bytes };
}

/** The server's own requests between two times, from the log scripts/lib/fetch-log.mjs writes. */
function serverFetches(file, from, to) {
  if (!file || !existsSync(file)) return undefined;
  const lines = readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));
  const during = lines.filter((l) => l.at >= from && l.at <= to);
  const slowest = [...during].sort((a, b) => b.ms - a.ms).slice(0, 3);
  return {
    count: during.length,
    espn: during.filter((l) => l.host.includes("espn")).length,
    supabase: during.filter((l) => l.host.includes("supabase")).length,
    bytes: during.reduce((sum, l) => sum + (l.bytes ?? 0), 0),
    slowest: slowest.map((l) => ({ host: l.host, path: l.path, ms: l.ms, bytes: l.bytes })),
  };
}

async function loadOnce(browser, { base, state, viewport, path, throttle, fetchLog, pause = 0 }) {
  const { context, page, bytes } = await newContext(browser, { state, viewport, throttle });
  const from = Date.now();
  try {
    const response = await page.goto(`${base}${path}`, { waitUntil: "load", timeout: 90_000 });
    if (new URL(page.url()).pathname.endsWith("/login")) throw new Error(`Signed out at ${path}`);
    // A security checkpoint (Vercel's firewall answers too many quick loads with 403) is not a page load.
    if (!response?.ok()) throw new Error(`${response?.status()} at ${path}: slow down with --pause`);
    const timings = await page.evaluate(readTimings);
    return {
      status: response?.status() ?? null,
      vercelId: response?.headers()["x-vercel-id"] ?? null,
      ...timings,
      ...bytes,
      serverFetches: serverFetches(fetchLog, from, Date.now()),
    };
  } finally {
    await context.close();
    // Spaced out so the run doesn't look like an attack to the host's firewall (or hammer ESPN on a cold server).
    await new Promise((resolve) => setTimeout(resolve, pause));
  }
}

/** Tabs a reader reaches from the sidebar or tab bar (not the detail pages, a second view or the profile). */
const isTab = (path) =>
  !path.includes("?") && !/\/(teams|players|games)\//.test(path) && !["/en", "/en/profile"].includes(path);

/** From Today, clicks each tab and times the click to the tab's first frame and to its content being filled in. */
async function navigateTabs(browser, { base, state, viewport, routes, throttle, hover = 0 }) {
  const { context, page } = await newContext(browser, { state, viewport, throttle });
  const results = [];
  try {
    for (const [name, path] of routes.filter(([, p]) => isTab(p))) {
      await page.goto(`${base}/en`, { waitUntil: "load", timeout: 90_000 });
      await page.waitForFunction(() => window.__contentReady != null, null, { timeout: 30_000 });
      // Partial prefetching fetches the visible links' shells; give it the moment a reader would.
      await page.waitForTimeout(1500);
      const link = page.locator(`nav a[href="${path}"]:visible`).first();
      if (!(await link.count())) continue;
      // A reader's pointer rests on a tab for a moment before the click (a finger touches before it lifts).
      if (hover) {
        await link.hover();
        await page.waitForTimeout(hover);
      }
      const started = await page.evaluate((p) => {
        window.__watchReady(p);
        return performance.now();
      }, path);
      await link.click();
      await page.waitForFunction(() => window.__contentReady != null, null, { timeout: 30_000 });
      const { shell, ready } = await page.evaluate(() => ({ shell: window.__shell, ready: window.__contentReady }));
      results.push({ name, path, shell: shell - started, contentReady: ready - started });
    }
  } finally {
    await context.close();
  }
  return results;
}

const median = (values) => {
  const sorted = values.filter((v) => v != null).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const ms = (v) => (v == null ? "-" : `${Math.round(v)}`);
const kb = (v) => (v == null ? "-" : `${Math.round(v / 1024)}`);
const change = (before, after) =>
  before == null || after == null
    ? "-"
    : `${after < before ? "" : "+"}${Math.round(((after - before) / before) * 100)}%`;

/** One run, or several comma-separated (say, desktop from one file and phone from another). */
const loadRuns = (files) => {
  const runs = files.split(",").map((file) => JSON.parse(readFileSync(file, "utf8")));
  return { pages: runs.flatMap((r) => r.pages), nav: runs.flatMap((r) => r.nav ?? []) };
};

const find = (run, path, viewport, key) =>
  run.pages.find((p) => p.path === path && p.viewport === viewport && p[key])?.[key];

/** Prints one run as Markdown tables: per viewport, the cold load and the warm median, and tab navigation. */
function table(files) {
  const run = loadRuns(files);
  for (const viewport of [...new Set(run.pages.map((p) => p.viewport))]) {
    console.log(`\n#### ${viewport}\n`);
    console.log(
      "| Page | Cold TTFB / FCP / LCP / ready | Warm TTFB / FCP / LCP / ready | CLS | JS KB | HTML KB | Cold server fetches (ESPN / Supabase) | Slowest cold fetch |",
    );
    console.log("| --- | --- | --- | --- | --- | --- | --- | --- |");
    const pages = run.pages.filter(
      (p, i, all) =>
        p.viewport === viewport && all.findIndex((q) => q.path === p.path && q.viewport === viewport) === i,
    );
    for (const { name, path } of pages) {
      const [c, w] = [find(run, path, viewport, "cold"), find(run, path, viewport, "warmMedian")];
      const four = (t) => (t ? `${ms(t.ttfb)} / ${ms(t.fcp)} / ${ms(t.lcp)} / ${ms(t.contentReady)}` : "-");
      const f = c?.serverFetches;
      const slow = f?.slowest?.[0];
      const where = slow && `${slow.host.split(".").slice(-2).join(".")} ${slow.path.slice(0, 50)}`;
      console.log(
        `| ${name} | ${four(c)} | ${four(w)} | ${(w?.cls ?? c?.cls)?.toFixed(3) ?? "-"} | ${kb(w?.scriptBytes ?? c?.scriptBytes)} | ${kb(w?.htmlBytes ?? c?.htmlBytes)} | ${f ? `${f.count} (${f.espn} / ${f.supabase})` : "-"} | ${slow ? `${where} ${slow.ms} ms` : "-"} |`,
      );
    }
    const nav = run.nav.filter((n) => n.viewport === viewport);
    if (nav.length) {
      console.log(`\nClient-side navigation from Today, ${viewport} (median ms):\n`);
      console.log("| Tab | Click to first frame | Click to content |");
      console.log("| --- | --- | --- |");
      for (const n of nav) console.log(`| ${n.name} | ${ms(n.shell)} | ${ms(n.contentReady)} |`);
    }
  }
}

/** Prints a Markdown table per viewport comparing two runs: FCP, LCP and content ready, cold and warm. */
function compare(beforeFiles, afterFiles) {
  const [before, after] = [loadRuns(beforeFiles), loadRuns(afterFiles)];
  for (const viewport of [...new Set(before.pages.map((p) => p.viewport))]) {
    console.log(`\n#### ${viewport}\n`);
    console.log(
      "| Page | Cold FCP | Cold LCP | Cold ready | Warm FCP | Warm LCP | Warm ready | Warm ready change | CLS | JS KB |",
    );
    console.log("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
    const pages = before.pages.filter(
      (p, i, all) =>
        p.viewport === viewport && all.findIndex((q) => q.path === p.path && q.viewport === viewport) === i,
    );
    for (const { name, path } of pages) {
      const [bc, ac] = [find(before, path, viewport, "cold"), find(after, path, viewport, "cold")];
      const [bw, aw] = [find(before, path, viewport, "warmMedian"), find(after, path, viewport, "warmMedian")];
      const pair = (b, a, k) => `${ms(b?.[k])} → ${ms(a?.[k])}`;
      const cls = (t) => (t?.cls == null ? "-" : t.cls.toFixed(3));
      console.log(
        `| ${name} | ${pair(bc, ac, "fcp")} | ${pair(bc, ac, "lcp")} | ${pair(bc, ac, "contentReady")} | ${pair(bw, aw, "fcp")} | ${pair(bw, aw, "lcp")} | ${pair(bw, aw, "contentReady")} | ${change(bw?.contentReady, aw?.contentReady)} | ${cls(bw)} → ${cls(aw)} | ${kb(bw?.scriptBytes)} → ${kb(aw?.scriptBytes)} |`,
      );
    }
    const navBefore = before.nav.filter((n) => n.viewport === viewport);
    if (navBefore.length) {
      console.log(`\nClient-side navigation from Today, ${viewport} (median ms, click to content):\n`);
      console.log("| Tab | Before | After | Change |");
      console.log("| --- | --- | --- | --- |");
      for (const b of navBefore) {
        const a = after.nav.find((n) => n.viewport === viewport && n.path === b.path);
        console.log(
          `| ${b.name} | ${ms(b.contentReady)} | ${ms(a?.contentReady)} | ${change(b.contentReady, a?.contentReady)} |`,
        );
      }
    }
  }
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === "--compare") return compare(argv[1], argv[2]);
  if (argv[0] === "--table") return table(argv[1]);
  const args = parseArgs(argv);
  const routes = args.routes ? ROUTES.filter(([, path]) => args.routes.split(",").includes(path)) : ROUTES;
  const viewports = args.viewports.split(",");
  const throttle = args.phoneThrottle;
  const fetchLog = args.fetchLog;
  const state = await signIn(args.base, args.label);
  const browser = await chromium.launch();
  const result = {
    base: args.base,
    label: args.label,
    startedAt: new Date().toISOString(),
    runs: args.runs,
    phoneThrottle: throttle,
    hover: args.hover,
    pages: [],
    nav: [],
  };

  const cold = {};
  if (args.coldViewport !== "none") {
    for (const [name, path] of routes) {
      const at = { base: args.base, state, viewport: args.coldViewport, path, throttle, fetchLog, pause: args.pause };
      cold[path] = await loadOnce(browser, at);
      const c = cold[path];
      console.log(
        `cold ${args.coldViewport} ${name}: ttfb ${ms(c.ttfb)} fcp ${ms(c.fcp)} lcp ${ms(c.lcp)} ready ${ms(c.contentReady)} fetches ${c.serverFetches?.count ?? "-"}`,
      );
    }
  }

  for (const viewport of viewports) {
    for (const [name, path] of routes) {
      const warm = [];
      for (let i = 0; i < args.runs; i++)
        warm.push(
          await loadOnce(browser, { base: args.base, state, viewport, path, throttle, fetchLog, pause: args.pause }),
        );
      const keys = warm.length ? Object.keys(warm[0]).filter((k) => typeof warm[0][k] === "number") : [];
      const warmMedian = warm.length ? Object.fromEntries(keys.map((k) => [k, median(warm.map((w) => w[k]))])) : null;
      result.pages.push({
        name,
        path,
        viewport,
        cold: viewport === args.coldViewport ? (cold[path] ?? null) : null,
        warmMedian,
        warm,
      });
      if (warmMedian) {
        console.log(
          `warm ${viewport} ${name}: ttfb ${ms(warmMedian.ttfb)} fcp ${ms(warmMedian.fcp)} lcp ${ms(warmMedian.lcp)} ready ${ms(warmMedian.contentReady)}`,
        );
      }
    }
    if (args.nav) {
      const runs = [];
      for (let i = 0; i < args.navRuns; i++)
        runs.push(
          await navigateTabs(browser, { base: args.base, state, viewport, routes, throttle, hover: args.hover }),
        );
      for (const { name, path } of runs[0]) {
        const same = runs.map((r) => r.find((n) => n.path === path)).filter(Boolean);
        const entry = {
          name,
          path,
          viewport,
          shell: median(same.map((n) => n.shell)),
          contentReady: median(same.map((n) => n.contentReady)),
        };
        result.nav.push(entry);
        console.log(`nav ${viewport} ${name}: first frame ${ms(entry.shell)} content ${ms(entry.contentReady)}`);
      }
    }
  }

  await browser.close();
  result.finishedAt = new Date().toISOString();
  mkdirSync(dirname(args.out), { recursive: true });
  writeFileSync(args.out, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`Wrote ${args.out}`);
}

await main();

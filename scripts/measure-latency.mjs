#!/usr/bin/env node
/**
 * Measures how fast every tab loads for a signed-in user, on desktop and phone.
 *
 *   node scripts/measure-latency.mjs --base https://sports-insight-delta.vercel.app --label prod
 *
 * It signs in with the e2e "sign in" project (tests/e2e/auth.setup.ts, so .env.local needs the Supabase keys),
 * then opens each page in a fresh browser context and reads the Navigation Timing and Paint APIs:
 * TTFB, server response time (request start to first byte), FCP, LCP, full load (load event end),
 * "content ready", the first frame with no loading skeleton left in the main area, and layout shift (CLS).
 * The first pass ("cold") opens each page once, before anything else in the run warms it;
 * after a new deploy or a long idle that is the cold start a user sees.
 * Then it loads each page --runs more times ("warm") and keeps the median.
 * Raw numbers go to --out (default /tmp/perf/<label>.json).
 *
 * Options: --viewports desktop,phone  --runs 5  --cold-viewport desktop|phone|none  --routes /en,/en/calendar
 *
 * To compare two runs as Markdown tables: node scripts/measure-latency.mjs --compare before.json after.json
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { chromium, devices } from "@playwright/test";

/** Every tab in the sidebar and phone tab bar (src/components/layout/nav-items.ts), plus the profile and detail pages. */
const ROUTES = [
  ["Today", "/en"],
  ["Calendar", "/en/calendar"],
  ["Players & Teams", "/en/explore"],
  ["Rankings", "/en/rankings"],
  ["Records", "/en/records"],
  ["Transactions", "/en/transactions"],
  ["Salaries", "/en/salaries"],
  ["Trending", "/en/trending"],
  ["Trips", "/en/trips"],
  ["Glossary", "/en/glossary"],
  ["Social", "/en/social"],
  ["Profile", "/en/profile"],
  ["Team (Lakers)", "/en/teams/13"],
  ["Player (LeBron James)", "/en/players/1966"],
];

/** The same devices as playwright.config.ts. */
const VIEWPORTS = {
  desktop: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
  phone: { ...devices["iPhone 15"] },
};

function parseArgs(argv) {
  const args = { runs: 5, viewports: "desktop,phone", coldViewport: "desktop" };
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i].replace(/^--/, "").replace(/-(\w)/g, (_, c) => c.toUpperCase());
    args[key] = argv[i + 1];
  }
  if (!args.base) throw new Error("Pass --base <url>, for example --base http://localhost:3500");
  args.base = args.base.replace(/\/$/, "");
  args.label ??= new URL(args.base).host;
  args.out ??= `/tmp/perf/${args.label}.json`;
  args.runs = Number(args.runs);
  return args;
}

/** Signs in through the e2e setup against `base` and returns a copy of the saved session for that host. */
function signIn(base, label) {
  execFileSync("npx", ["playwright", "test", "--project", "sign in", "--reporter", "line"], {
    stdio: "inherit",
    // Node's fetch (the Supabase admin client) only uses HTTPS_PROXY when told to.
    env: { ...process.env, E2E_BASE_URL: base, ...(process.env.HTTPS_PROXY ? { NODE_USE_ENV_PROXY: "1" } : {}) },
  });
  const state = `/tmp/perf/auth-${label}.json`;
  mkdirSync(dirname(state), { recursive: true });
  copyFileSync("playwright/.auth/user.json", state);
  return state;
}

/**
 * Runs in the page before any of its scripts and notes the first frame in which the page is filled in:
 * the main area is there and none of its loading skeletons (src/components/ui/skeleton.tsx) are left.
 * The shell can arrive at once while the data streams in later, so this is when the user sees the page.
 */
function watchContentReady() {
  // Layout shift as the page streams in (CLS, summed over the load; no input happens during it).
  window.__cls = 0;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value;
  }).observe({ type: "layout-shift", buffered: true });
  const tick = () => {
    const main = document.querySelector("main");
    if (main && main.childElementCount && !main.querySelector("div.animate-pulse")) {
      window.__contentReady = performance.now();
      return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** Runs in the page once it has loaded; waits a beat so LCP from late streamed content is recorded. */
async function readTimings() {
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
  const resources = performance.getEntriesByType("resource");
  const bytes = (type) => resources.filter((r) => r.initiatorType === type).reduce((sum, r) => sum + r.transferSize, 0);
  return {
    ttfb: nav.responseStart,
    server: nav.responseStart - nav.requestStart,
    fcp,
    lcp: lcp || null,
    domContentLoaded: nav.domContentLoadedEventEnd,
    contentReady: window.__contentReady ?? null,
    cls: window.__cls,
    load: nav.loadEventEnd,
    htmlBytes: nav.encodedBodySize,
    scriptBytes: bytes("script"),
    imageBytes: bytes("img"),
  };
}

async function loadOnce(browser, { base, state, viewport, path }) {
  const proxy = process.env.HTTPS_PROXY
    ? { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" }
    : undefined;
  const context = await browser.newContext({ ...VIEWPORTS[viewport], storageState: state, proxy });
  await context.addInitScript(watchContentReady);
  const page = await context.newPage();
  try {
    const response = await page.goto(`${base}${path}`, { waitUntil: "load", timeout: 60_000 });
    if (new URL(page.url()).pathname.endsWith("/login")) throw new Error(`Signed out at ${path}`);
    const timings = await page.evaluate(readTimings);
    return { status: response?.status() ?? null, vercelId: response?.headers()["x-vercel-id"] ?? null, ...timings };
  } finally {
    await context.close();
  }
}

const median = (values) => {
  const sorted = values.filter((v) => v != null).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const ms = (v) => (v == null ? "-" : `${Math.round(v)}`);
const change = (before, after) =>
  before == null || after == null
    ? "-"
    : `${after < before ? "" : "+"}${Math.round(((after - before) / before) * 100)}%`;

/**
 * Prints a Markdown table per viewport comparing two runs: TTFB / LCP (ms) for the cold load and the warm
 * median, before and after, and the change in LCP.
 */
function compare(beforeFile, afterFile) {
  // Each side may be several runs, comma-separated (say, warm loads from one and phone cold loads from another).
  const load = (files) => ({
    pages: files.split(",").flatMap((file) => JSON.parse(readFileSync(file, "utf8")).pages),
  });
  const [before, after] = [load(beforeFile), load(afterFile)];
  const find = (run, path, viewport, key) =>
    run.pages.find((p) => p.path === path && p.viewport === viewport && p[key])?.[key];
  for (const viewport of [...new Set(before.pages.map((p) => p.viewport))]) {
    console.log(`\n#### ${viewport}\n`);
    console.log(
      "| Tab | Before cold TTFB / LCP | Before warm TTFB / LCP | After cold TTFB / LCP | After warm TTFB / LCP | Cold LCP | Warm LCP |",
    );
    console.log("| --- | --- | --- | --- | --- | --- | --- |");
    const pages = before.pages.filter(
      (p, i, all) =>
        p.viewport === viewport && all.findIndex((q) => q.path === p.path && q.viewport === viewport) === i,
    );
    for (const { name, path } of pages) {
      const [bc, ac] = [find(before, path, viewport, "cold"), find(after, path, viewport, "cold")];
      const [bw, aw] = [find(before, path, viewport, "warmMedian"), find(after, path, viewport, "warmMedian")];
      const pair = (t) => (t ? `${ms(t.ttfb)} / ${ms(t.lcp)}` : "-");
      console.log(
        `| ${name} | ${pair(bc)} | ${pair(bw)} | ${pair(ac)} | ${pair(aw)} | ${change(bc?.lcp, ac?.lcp)} | ${change(bw?.lcp, aw?.lcp)} |`,
      );
    }
  }
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === "--compare") return compare(argv[1], argv[2]);
  const args = parseArgs(argv);
  const routes = args.routes ? ROUTES.filter(([, path]) => args.routes.split(",").includes(path)) : ROUTES;
  const viewports = args.viewports.split(",");
  const state = signIn(args.base, args.label);
  const browser = await chromium.launch();
  const result = {
    base: args.base,
    label: args.label,
    startedAt: new Date().toISOString(),
    runs: args.runs,
    pages: [],
  };

  const cold = {};
  if (args.coldViewport !== "none") {
    for (const [name, path] of routes) {
      cold[path] = await loadOnce(browser, { base: args.base, state, viewport: args.coldViewport, path });
      console.log(
        `cold ${args.coldViewport} ${name}: ttfb ${cold[path].ttfb.toFixed(0)} lcp ${cold[path].lcp?.toFixed(0)} ready ${cold[path].contentReady?.toFixed(0)}`,
      );
    }
  }

  for (const viewport of viewports) {
    for (const [name, path] of routes) {
      const warm = [];
      for (let i = 0; i < args.runs; i++)
        warm.push(await loadOnce(browser, { base: args.base, state, viewport, path }));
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
          `warm ${viewport} ${name}: ttfb ${warmMedian.ttfb?.toFixed(0)} lcp ${warmMedian.lcp?.toFixed(0)} ready ${warmMedian.contentReady?.toFixed(0)}`,
        );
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

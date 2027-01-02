/* The installed app's service worker, served at /sw.js by src/app/sw.js/route.ts with the deploy's version.
 *
 * Online, the site works as if it weren't here: pages load from the network, and data, sign-in, server actions
 * and Supabase are never answered from a store. What it adds:
 *   1. Hashed build files (/_next/static/...) come from a cache once fetched, so the app opens fast. They never
 *      change under one name; each deploy fills a cache of its own (static-<version>).
 *   2. Offline mode (docs/features.md): signed-in pages she opened, and the pages of a game she saved for offline
 *      (her prep, the post-game page, both teams and their players, Today), are kept for her alone
 *      (pages-<her key>), with ESPN's headshots and logos (images). With no connection, or one too slow to answer
 *      in a few seconds, a kept page is shown, marked with when it was saved (data-offline-saved on <html>, which
 *      the page's banner reads). A page she never kept shows the small offline page instead.
 *   3. Notifications (src/features/push): a push shows the brief's notification, and tapping it opens the story,
 *      in the app's window if one is open.
 *
 * Kept pages are hers only: the page tells the worker who is signed in (SET_USER, a hash of the account id);
 * another account's pages are wiped first, and signing out wipes them (the sign-in page, the sign-out route, a
 * server action that sends her to sign in, and the sign-out button itself). Sign-in pages, the emailed link's
 * landing, API routes, server actions, prefetches and other sites are never stored.
 *
 * Each deploy serves a new version of this file, which the page notices (see service-worker-updates.tsx). The new
 * worker waits until the page tells it to take over, then drops the old offline page and the build files no kept
 * page needs. Saved games from an older deploy are fetched again the next time the app is open online, so an old
 * app shell never outlives the deploy; until then they open with their own build files.
 * Plain script (no imports or build step), so it runs as served. The pure helpers are unit tested
 * (tests/unit/service-worker.test.ts), the rest end to end (tests/e2e/offline.spec.ts, tests/e2e/pwa.spec.ts).
 */

const VERSION = "__APP_VERSION__";
const LOCALES = ["en", "zh"];
const DEFAULT_LOCALE = "en";
const LOCALE_COOKIE = "si-locale";
const STATIC_PREFIX = "static-";
const STATIC_CACHE = `${STATIC_PREFIX}${VERSION}`;
const OFFLINE_CACHE = `offline-${VERSION}`;
const IMAGE_CACHE = "images";
/** One per account (src/features/pwa/offline-worker.ts deletes these too, on sign-out). */
const PAGES_PREFIX = "pages-";
const SESSION_CACHE = "session";
/** Where, in her pages cache, the list of what is kept and why lives. */
const META_URL = "/__offline/meta";
const USER_URL = "/__offline/user";
/** The build files of one deploy; the oldest go first. */
const STATIC_LIMIT = 400;
const IMAGE_LIMIT = 600;
const IMAGE_HOST = "a.espncdn.com";
const DAY = 86_400_000;
/** What kept pages may take: the games she saved last, and pages she opened lately. */
const LIMITS = {
  games: 3,
  recent: 40,
  bytes: 60 * 1024 * 1024,
  /** A saved game goes this long after its tip-off. */
  gameKeepMs: 2 * DAY,
  recentKeepMs: 7 * DAY,
};
/** Pages anyone can open (src/proxy.ts): never kept. */
const PUBLIC_SECTIONS = ["login", "auth", "offline", "privacy", "terms"];
/** How long a page with a kept copy waits for the network before the copy answers. */
const NETWORK_WAIT_MS = 4000;
/** After a wait ran out, pages with a kept copy answer from it at once for this long (or until the network answers). */
const TROUBLE_MS = 20_000;
/** A kept page she keeps using online is saved again at most this often (after her own changes, sooner). */
const REFRESH_EVERY_MS = 5 * 60_000;
const REFRESH_AFTER_CHANGE_MS = 20_000;
/** A saved game still ahead is saved again when the app is open online and its copy is older than this. */
const GAME_REFRESH_MS = 3 * 3_600_000;
/** A game that didn't save in full is tried again after this. */
const RETRY_MS = 15 * 60_000;
const SAVE_CONCURRENCY = 3;
const SAVE_TIMEOUT_MS = 30_000;
const IMAGES_PER_PAGE = 80;

const offlinePath = (locale) => `/${locale}/offline`;

/**
 * What to do with a request:
 * - "static": cache first (hashed build files).
 * - "page": a page load: the network, else her kept copy, else the offline page.
 * - "data": in-app navigation data (RSC) for a page: the network, but for a page with a kept copy it gives up
 *   when the network hangs, so Next.js falls back to a full page load, which the copy answers.
 * - "action": a server action: the network; then her kept copy of the page is saved again, or all are wiped
 *   when it signed her out.
 * - "image": ESPN's headshots and logos, cache first.
 * - "signout": the sign-out route: wipes her kept pages, then the network.
 * - "network": left alone (prefetches, API routes, Supabase, partial downloads).
 */
function strategyFor(request, origin) {
  const url = new URL(request.url);
  if (url.origin !== origin) {
    return request.method === "GET" && url.hostname === IMAGE_HOST && request.destination === "image"
      ? "image"
      : "network";
  }
  if (request.method !== "GET") return request.headers.get("next-action") ? "action" : "network";
  if (request.headers.get("next-action") || request.headers.has("range")) return "network";
  if (url.pathname.startsWith("/_next/static/")) return "static";
  if (request.mode === "navigate") return isPage(url.pathname, "auth/signout") ? "signout" : "page";
  if (
    request.headers.get("rsc") === "1" &&
    !request.headers.has("next-router-prefetch") &&
    !request.headers.has("next-router-segment-prefetch") &&
    pageKey(url.href, origin)
  ) {
    return "data";
  }
  return "network";
}

/** Whether `pathname` is this page (e.g. "login") in one of the languages. */
function isPage(pathname, page) {
  const [, locale, ...rest] = pathname.replace(/\/+$/, "").split("/");
  return LOCALES.includes(locale) && rest.join("/") === page;
}

/**
 * The key a signed-in page is kept under: its path and query, without Next.js's `_rsc` marker, the query sorted
 * and no trailing slash. Null for anything that is never kept: other sites, public pages, files, API routes.
 */
function pageKey(href, origin) {
  const url = new URL(href, origin);
  if (url.origin !== origin) return null;
  const [, locale, section] = url.pathname.split("/");
  if (!LOCALES.includes(locale) || PUBLIC_SECTIONS.includes(section ?? "")) return null;
  // A file (the manifest, an icon): pages have no extension.
  if (/\.[a-z0-9]+$/i.test(url.pathname)) return null;
  url.searchParams.delete("_rsc");
  url.searchParams.sort();
  const path = url.pathname.replace(/\/+$/, "");
  const search = url.searchParams.toString();
  return search ? `${path}?${search}` : path;
}

/** The language of a page address, else the one she picked last, else English. */
function localeFor(pathname, savedLocale) {
  const first = pathname.split("/")[1];
  if (LOCALES.includes(first)) return first;
  return LOCALES.includes(savedLocale) ? savedLocale : DEFAULT_LOCALE;
}

/** The build files a page loads (scripts, styles, fonts), so its offline copy renders with no connection. */
function staticAssetsIn(html) {
  const found = html.match(/\/_next\/static\/[^"'\s\\)<>]+/g) ?? [];
  return [...new Set(found.map((path) => path.replace(/&amp;/g, "&")))];
}

/**
 * Of a srcset, the image a phone with this pixel ratio loads: for widths ("96w"), the smallest at least as wide
 * as `sizes` (in px) times the ratio; for densities ("2x"), the smallest at least the ratio. Else the largest.
 */
function pickFromSrcset(srcset, sizes, dpr) {
  const candidates = srcset
    .split(/,\s+/)
    .map((part) => {
      const [url, descriptor = "1x"] = part.trim().split(/\s+/);
      return { url, value: Number.parseFloat(descriptor) || 1 };
    })
    .filter((c) => c.url)
    .sort((a, b) => a.value - b.value);
  if (!candidates.length) return undefined;
  const widths = /\d+w\b/.test(srcset);
  const px = Number.parseFloat(/(\d+(?:\.\d+)?)px\s*$/.exec(sizes ?? "")?.[1] ?? "");
  const target = widths ? (Number.isFinite(px) ? px : 400) * dpr : dpr;
  return (candidates.find((c) => c.value >= target) ?? candidates.at(-1)).url;
}

/** The ESPN images a page shows (one size each, the one this phone loads), for its offline copy. */
function imagesIn(html, dpr) {
  const found = new Set();
  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
    const attr = (name) => new RegExp(`\\s${name}="([^"]*)"`, "i").exec(tag)?.[1].replace(/&amp;/g, "&");
    const srcset = attr("srcset");
    const url = (srcset && pickFromSrcset(srcset, attr("sizes"), dpr)) || attr("src");
    if (url?.startsWith(`https://${IMAGE_HOST}/`)) found.add(url);
  }
  return [...found].slice(0, IMAGES_PER_PAGE);
}

/** The image an ESPN address shows, whatever size was asked (the resizer's `img`, else the path). */
function imageIdentity(href) {
  const url = new URL(href);
  return url.searchParams.get("img") ?? url.pathname;
}

/** Marks a kept page with when it was saved; its banner reads it (src/features/pwa/offline-status.ts). */
function markSaved(html, savedAt) {
  return html.replace(/<html(?=[\s>])/i, `<html data-offline-saved="${savedAt}"`);
}

/** Nothing kept yet. */
const emptyMeta = () => ({ pages: {}, games: {} });

/**
 * What stays after a change, and which pages go:
 * - Saved games: those whose tip-off is at most two days ago, the last saved first, at most three.
 * - Pages she opened lately that no game keeps: from this deploy, opened in the last week, the latest 40.
 * - Then, over the size budget, the oldest of those pages go first, then the oldest games (never the last one).
 */
function planEviction(meta, now, limits, build) {
  const games = Object.entries(meta.games)
    .filter(([, g]) => g.tipOff >= now - limits.gameKeepMs)
    .sort(([, a], [, b]) => b.savedAt - a.savedAt)
    .slice(0, limits.games);
  const inGames = () => new Set(games.flatMap(([, g]) => g.urls));
  let gamePages = inGames();
  const recent = Object.entries(meta.pages)
    .filter(([key, p]) => !gamePages.has(key) && p.build === build && p.visitedAt >= now - limits.recentKeepMs)
    .sort(([, a], [, b]) => b.visitedAt - a.visitedAt)
    .slice(0, limits.recent)
    .map(([key]) => key);
  const bytesOf = (keys) => [...keys].reduce((sum, key) => sum + (meta.pages[key]?.bytes ?? 0), 0);
  while (bytesOf(gamePages) + bytesOf(recent) > limits.bytes && (recent.length || games.length > 1)) {
    if (recent.length) recent.pop();
    else {
      games.pop();
      gamePages = inGames();
    }
  }
  const keep = new Set([...gamePages, ...recent]);
  const pages = Object.fromEntries(Object.entries(meta.pages).filter(([key]) => keep.has(key)));
  const drop = Object.keys(meta.pages).filter((key) => !keep.has(key));
  return { meta: { pages, games: Object.fromEntries(games) }, drop };
}

/**
 * Saved games to save again now: those kept from an older deploy, those that didn't save in full a while ago,
 * and those still ahead (or on) whose copy is older than `after`.
 */
function gamesToRefresh(meta, now, build, after) {
  return Object.entries(meta.games)
    .filter(([, game]) => {
      const older = game.urls.some((key) => meta.pages[key] && meta.pages[key].build !== build);
      const ahead = game.tipOff > now - 4 * 3_600_000;
      const age = now - game.savedAt;
      return older || (!game.complete && age > RETRY_MS) || (ahead && age > after);
    })
    .map(([id]) => id);
}

/** Build versions her kept pages were saved under: their build files stay. */
const buildsIn = (meta) => new Set(Object.values(meta.pages).map((p) => p.build));

// ---- State ----------------------------------------------------------------------------------------------------

const state = {
  /** Her key, null when no one is signed in, undefined until read from the session cache. */
  user: undefined,
  /** Goes up on every wipe: work started before it doesn't write. */
  epoch: 0,
  /** When a page last waited for the network in vain. */
  troubleAt: 0,
  /** When each kept page was last saved again. */
  refreshedAt: new Map(),
  /** Games being saved: id -> { done, total, failed }. */
  jobs: new Map(),
  /** Saving stale games again is under way. */
  refreshing: false,
};

const validUser = (value) => (typeof value === "string" && /^[a-f0-9]{16,64}$/.test(value) ? value : null);
const json = (value) => new Response(JSON.stringify(value), { headers: { "content-type": "application/json" } });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function currentUser() {
  if (state.user === undefined) {
    const saved = await caches.match(USER_URL, { cacheName: SESSION_CACHE });
    const user = saved ? validUser((await saved.json().catch(() => ({}))).user) : null;
    if (state.user === undefined) state.user = user;
  }
  return state.user;
}

async function wipePages() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(PAGES_PREFIX)).map((name) => caches.delete(name)));
}

let userLock = Promise.resolve();

/** Who is signed in now; another account's (or no one's) kept pages are wiped first. One change at a time. */
function setUser(user) {
  const run = userLock.then(() => applyUser(user));
  userLock = run.catch(() => {});
  return run;
}

async function applyUser(user) {
  if ((await currentUser()) === user) return;
  state.epoch += 1;
  state.jobs.clear();
  state.refreshedAt.clear();
  state.user = user;
  await wipePages();
  const session = await caches.open(SESSION_CACHE);
  if (user) await session.put(USER_URL, json({ user }));
  else await session.delete(USER_URL);
}

const forgetUser = () => setUser(null);

// ---- Her kept pages -------------------------------------------------------------------------------------------

let metaLock = Promise.resolve();

async function readMeta(cache) {
  const saved = await cache.match(META_URL);
  const meta = saved ? await saved.json().catch(() => undefined) : undefined;
  return meta?.pages && meta?.games ? meta : emptyMeta();
}

/** Changes her list of kept pages (one change at a time), then lets go of what no longer fits. */
function updateMeta(user, epoch, change) {
  const run = metaLock.then(async () => {
    if (epoch !== state.epoch || state.user !== user) return undefined;
    const cache = await caches.open(PAGES_PREFIX + user);
    const meta = await readMeta(cache);
    change(meta);
    const plan = planEviction(meta, Date.now(), LIMITS, VERSION);
    await Promise.all(plan.drop.map((key) => cache.delete(key)));
    await cache.put(META_URL, json(plan.meta));
    return plan.meta;
  });
  metaLock = run.catch(() => {});
  return run;
}

async function metaOf(user) {
  if (!user || !(await caches.has(PAGES_PREFIX + user))) return emptyMeta();
  return readMeta(await caches.open(PAGES_PREFIX + user));
}

async function keptPage(user, key) {
  if (!user || !key || !(await caches.has(PAGES_PREFIX + user))) return undefined;
  return (await caches.open(PAGES_PREFIX + user)).match(key);
}

/** A whole page from this site: nothing else is worth keeping. */
function isKeepable(response) {
  return (
    response.status === 200 &&
    response.type === "basic" &&
    !response.redirected &&
    (response.headers.get("content-type") ?? "").includes("text/html")
  );
}

/** Keeps a page for her once all of it has come in. Returns its HTML, or undefined when it wasn't kept. */
async function keepPage(user, key, response, { visited }) {
  const epoch = state.epoch;
  if (!user || !key || !isKeepable(response)) return undefined;
  const html = await response.text();
  if (epoch !== state.epoch || state.user !== user) return undefined;
  const now = Date.now();
  const savedAt = new Date(now).toISOString();
  const cache = await caches.open(PAGES_PREFIX + user);
  await cache.put(
    key,
    new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "x-offline-saved-at": savedAt } }),
  );
  await updateMeta(user, epoch, (meta) => {
    meta.pages[key] = {
      savedAt: now,
      build: VERSION,
      bytes: new Blob([html]).size,
      visitedAt: visited ? now : (meta.pages[key]?.visitedAt ?? 0),
    };
  });
  state.refreshedAt.set(key, now);
  return html;
}

/**
 * Fetches one of her pages as she would open it, signed in, and keeps it with its build files and images.
 * "missing" for a page that isn't there (a player traded away since): nothing to keep, and nothing to retry.
 */
async function savePage(user, key, dpr) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SAVE_TIMEOUT_MS);
  try {
    const response = await fetch(key, {
      credentials: "same-origin",
      redirect: "manual",
      cache: "no-store",
      headers: { accept: "text/html" },
      signal: controller.signal,
    });
    // The site sends signed-out visitors to sign in.
    if (response.type === "opaqueredirect") return "signedOut";
    if (response.status === 404) return "missing";
    const html = await keepPage(user, key, response, { visited: false });
    if (html === undefined) return "failed";
    await Promise.all([keepAssets(html), keepImages(imagesIn(html, dpr))]);
    return "saved";
  } catch {
    return "failed";
  } finally {
    clearTimeout(timer);
  }
}

async function keepAssets(html) {
  const cache = await caches.open(STATIC_CACHE);
  await Promise.all(
    staticAssetsIn(html).map(async (path) => {
      if (await caches.match(path)) return;
      const asset = await fetch(path).catch(() => undefined);
      if (asset?.ok) await cache.put(path, asset);
    }),
  );
}

async function keepImages(urls) {
  const cache = await caches.open(IMAGE_CACHE);
  await Promise.all(
    urls.map(async (url) => {
      if (await cache.match(url)) return;
      const image = await fetch(url, { mode: "cors", credentials: "omit" }).catch(() => undefined);
      if (image?.ok) await cache.put(url, image);
    }),
  );
}

/** Tells every open page how saving a game goes (src/features/pwa/components/save-offline.tsx listens). */
async function broadcast(message) {
  for (const client of await self.clients.matchAll({ type: "window" })) client.postMessage(message);
}

/**
 * Saves a game's pages for offline, a few at a time. `game.urls` are her pages for it
 * (src/features/pwa/offline-bundle.ts). A game being saved already is left to finish.
 */
async function saveGame({ user, game, dpr }) {
  user = validUser(user);
  if (!user || typeof game?.id !== "string" || !Array.isArray(game.urls)) return { ok: false, error: "invalid" };
  if ((await currentUser()) !== user) await setUser(user);
  if (state.jobs.has(game.id)) return { ok: true, running: true };
  const epoch = state.epoch;
  const keys = [...new Set(game.urls.map((url) => pageKey(String(url), self.location.origin)).filter(Boolean))];
  const job = { done: 0, total: keys.length, failed: 0 };
  state.jobs.set(game.id, job);
  // Listed first, so each page it keeps is kept for it from the first one.
  await updateMeta(user, epoch, (meta) => {
    const before = meta.games[game.id];
    meta.games[game.id] = {
      label: String(game.label ?? ""),
      tipOff: Date.parse(game.tipOff) || Date.now(),
      urls: keys,
      savedAt: before?.savedAt ?? Date.now(),
      complete: before?.complete ?? false,
    };
  });
  let signedOut = false;
  const queue = [...keys];
  const worker = async () => {
    while (queue.length && !signedOut && epoch === state.epoch) {
      const result = await savePage(user, queue.shift(), Number(dpr) || 2);
      if (result === "signedOut") signedOut = true;
      if (result === "failed" || result === "signedOut") job.failed += 1;
      job.done += 1;
      await broadcast({ type: "offline-progress", game: game.id, done: job.done, total: job.total });
    }
  };
  try {
    await Promise.all(Array.from({ length: SAVE_CONCURRENCY }, worker));
  } finally {
    if (state.jobs.get(game.id) === job) state.jobs.delete(game.id);
  }
  if (signedOut) {
    await forgetUser();
    await broadcast({ type: "offline-saved", game: game.id, ok: false });
    return { ok: false, error: "signedOut" };
  }
  await updateMeta(user, epoch, (meta) => {
    const entry = meta.games[game.id];
    if (entry) Object.assign(entry, { savedAt: Date.now(), complete: job.failed === 0 });
  });
  await cleanCaches();
  await broadcast({ type: "offline-saved", game: game.id, ok: job.failed === 0 });
  return { ok: job.failed === 0, failed: job.failed };
}

/** Saves again what has gone stale (games from an older deploy, or ahead and hours old). Online only. */
async function refreshSaved(user, dpr) {
  user = validUser(user);
  if (!user || (await currentUser()) !== user || state.refreshing) return;
  state.refreshing = true;
  try {
    const meta = await metaOf(user);
    for (const id of gamesToRefresh(meta, Date.now(), VERSION, GAME_REFRESH_MS)) {
      const { label, tipOff, urls } = meta.games[id];
      await saveGame({ user, game: { id, label, tipOff: new Date(tipOff).toISOString(), urls }, dpr });
    }
    // Pages opened under an older deploy go (planEviction keeps only this deploy's).
    if (await caches.has(PAGES_PREFIX + user)) await updateMeta(user, state.epoch, () => {});
    await cleanCaches();
  } finally {
    state.refreshing = false;
  }
}

/**
 * Saves a kept page again in the background, at most every few minutes (sooner after her own change), so what
 * she sees online is what she gets offline. Pages she never kept are left alone.
 */
async function refreshSoon(key, afterChange) {
  const user = await currentUser();
  if (!user || !key) return;
  const page = (await metaOf(user)).pages[key];
  if (!page) return;
  const now = Date.now();
  const last = state.refreshedAt.get(key) ?? page.savedAt;
  if (now - last < (afterChange ? REFRESH_AFTER_CHANGE_MS : REFRESH_EVERY_MS)) return;
  state.refreshedAt.set(key, now);
  // After a change, once the server has it.
  if (afterChange) await sleep(1500);
  const response = await fetch(key, {
    credentials: "same-origin",
    redirect: "manual",
    headers: { accept: "text/html" },
  }).catch(() => undefined);
  if (response?.type === "opaqueredirect") await forgetUser();
  else if (response) await keepPage(user, key, response, { visited: page.visitedAt > 0 });
}

async function clientKey(clientId) {
  const client = clientId ? await self.clients.get(clientId) : undefined;
  return client ? pageKey(client.url, self.location.origin) : null;
}

// ---- Build files and images -----------------------------------------------------------------------------------

/** Keeps this deploy's build files and those her kept pages need, each cache within its limit. */
async function cleanCaches() {
  const keep = buildsIn(await metaOf(await currentUser()));
  keep.add(VERSION);
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith(STATIC_PREFIX) && !keep.has(name.slice(STATIC_PREFIX.length)))
      .map((name) => caches.delete(name)),
  );
  await Promise.all([trim(STATIC_CACHE, STATIC_LIMIT), trim(IMAGE_CACHE, IMAGE_LIMIT)]);
}

async function trim(name, limit) {
  if (!(await caches.has(name))) return;
  const cache = await caches.open(name);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((key) => cache.delete(key)));
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") await (await caches.open(STATIC_CACHE)).put(request, response.clone());
  return response;
}

/** Shown for an image with no connection and no copy: nothing, rather than a broken image. */
const blankImage = () =>
  new Response('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>', {
    headers: { "content-type": "image/svg+xml" },
  });

/**
 * ESPN images: from the cache once seen (they don't change under one address), else the network, kept. With no
 * connection, the same image at another size, else a blank.
 */
async function handleImage(event) {
  const { request } = event;
  const cache = await caches.open(IMAGE_CACHE);
  const hit = await cache.match(request.url);
  if (hit) return hit;
  try {
    const response = await fetch(request.url, { mode: "cors", credentials: "omit" });
    if (response.ok) event.waitUntil(cache.put(request.url, response.clone()).catch(() => {}));
    return response;
  } catch {
    // Turned away as CORS rather than offline: the image as the page asked for it, not kept.
    const plain = await fetch(request).catch(() => undefined);
    if (plain) return plain;
    const wanted = imageIdentity(request.url);
    const similar = (await cache.keys()).reverse().find((key) => imageIdentity(key.url) === wanted);
    return (similar && (await cache.match(similar))) ?? blankImage();
  }
}

// ---- Pages ----------------------------------------------------------------------------------------------------

async function savedLocale() {
  try {
    return (await self.cookieStore?.get(LOCALE_COOKIE))?.value;
  } catch {
    return undefined;
  }
}

async function offlinePage(url) {
  const locale = localeFor(url.pathname, await savedLocale());
  return caches.match(offlinePath(locale), { cacheName: OFFLINE_CACHE });
}

/** The network's answer (or error), or `{ timeout }` after `ms` (0: at once, unless it has already come). */
async function within(promise, ms) {
  let timer;
  const timeout = new Promise((resolve) => (timer = setTimeout(() => resolve({ timeout: true }), ms)));
  const result = await Promise.race([
    promise.then(
      (response) => ({ response }),
      (error) => ({ error }),
    ),
    timeout,
  ]);
  clearTimeout(timer);
  return result;
}

const inTrouble = () => Date.now() - state.troubleAt < TROUBLE_MS;

/** A kept page, as the browser gets it: marked with when it was saved. */
async function fromKept(kept) {
  const savedAt = kept.headers.get("x-offline-saved-at") ?? "";
  return new Response(markSaved(await kept.text(), savedAt), {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

/** What a page from the network means for her kept pages: the sign-in page means no one is signed in. */
function afterPage(event, response, key, user) {
  const url = new URL(response.url || event.request.url);
  if (response.ok && response.type === "basic" && !response.redirected && isPage(url.pathname, "login")) {
    event.waitUntil(forgetUser());
    return;
  }
  if (user && key && isKeepable(response)) {
    const copy = response.clone();
    event.waitUntil(keepPage(user, key, copy, { visited: true }).catch(() => {}));
  }
}

async function handlePage(event) {
  const url = new URL(event.request.url);
  const key = pageKey(url.href, self.location.origin);
  const user = key ? await currentUser() : null;
  const kept = await keptPage(user, key);
  const network = (async () => (await event.preloadResponse) ?? fetch(event.request))();
  if (!kept) {
    try {
      const response = await network;
      afterPage(event, response, key, user);
      return response;
    } catch (error) {
      const offline = await offlinePage(url);
      if (offline) return offline;
      throw error;
    }
  }
  const result = await within(network, inTrouble() ? 0 : NETWORK_WAIT_MS);
  if (result.response && result.response.status < 500) {
    state.troubleAt = 0;
    afterPage(event, result.response, key, user);
    return result.response;
  }
  // Still on its way (a connection too slow to use): kept when it comes, for next time, and till then the next
  // pages don't wait for it. No connection at all fails at once, with nothing to wait for.
  if (result.timeout) {
    state.troubleAt = Date.now();
    event.waitUntil(
      network
        .then((response) => {
          state.troubleAt = 0;
          afterPage(event, response, key, user);
        })
        .catch(() => {}),
    );
  }
  return fromKept(kept);
}

async function handleData(event) {
  const key = pageKey(event.request.url, self.location.origin);
  const network = fetch(event.request);
  if (!(await keptPage(await currentUser(), key))) return network;
  const result = await within(network, inTrouble() ? 0 : NETWORK_WAIT_MS);
  if (result.response) {
    state.troubleAt = 0;
    event.waitUntil(refreshSoon(key, false).catch(() => {}));
    return result.response;
  }
  if (result.timeout) state.troubleAt = Date.now();
  network.catch(() => {});
  // Not navigation data: Next.js loads the page in full instead, which her kept copy answers.
  return new Response("", { status: 503, headers: { "cache-control": "no-store" } });
}

async function handleAction(event) {
  const response = await fetch(event.request);
  const redirect = (response.headers.get("x-action-redirect") ?? "").split(";")[0];
  if (redirect && isPage(new URL(redirect, self.location.origin).pathname, "login")) event.waitUntil(forgetUser());
  else if (response.ok) {
    event.waitUntil(
      clientKey(event.clientId)
        .then((key) => refreshSoon(key, true))
        .catch(() => {}),
    );
  }
  return response;
}

async function handleSignOut(event) {
  await forgetUser();
  return (await event.preloadResponse) ?? fetch(event.request);
}

// ---- Install and updates --------------------------------------------------------------------------------------

async function precacheOffline() {
  const [offline, assets] = await Promise.all([caches.open(OFFLINE_CACHE), caches.open(STATIC_CACHE)]);
  await Promise.all(
    LOCALES.map(async (locale) => {
      const response = await fetch(offlinePath(locale), { cache: "reload", credentials: "omit" });
      if (!response.ok) throw new Error(`Offline page ${locale}: ${response.status}`);
      const html = await response.clone().text();
      await offline.put(offlinePath(locale), response);
      await Promise.all(
        staticAssetsIn(html).map(async (path) => {
          if (await caches.match(path)) return;
          const asset = await fetch(path);
          if (asset.ok) await assets.put(path, asset);
        }),
      );
    }),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(precacheOffline());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const user = await currentUser();
      const keep = [OFFLINE_CACHE, IMAGE_CACHE, SESSION_CACHE, user && PAGES_PREFIX + user];
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => !keep.includes(name) && !name.startsWith(STATIC_PREFIX))
          .map((name) => caches.delete(name)),
      );
      await cleanCaches();
      // Page loads start while the worker is still waking up.
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })(),
  );
});

/** What the pages' offline cards show: her saved games, the pages each keeps, and any being saved now. */
async function offlineStatus(user) {
  const current = await currentUser();
  if (!current || (user !== undefined && validUser(user) !== current)) return { games: {}, jobs: {} };
  const meta = await metaOf(current);
  const games = Object.fromEntries(
    Object.entries(meta.games).map(([id, game]) => [
      id,
      {
        label: game.label,
        tipOff: game.tipOff,
        savedAt: game.savedAt,
        complete: game.complete,
        pages: game.urls.map((key) => ({ key, saved: Boolean(meta.pages[key]) })),
      },
    ]),
  );
  return { games, jobs: Object.fromEntries(state.jobs) };
}

self.addEventListener("message", (event) => {
  const data = event.data ?? {};
  const reply = (value) => event.ports[0]?.postMessage(value);
  const answer = (work) => event.waitUntil(work.then(reply, () => reply(undefined)));
  switch (data.type) {
    case "SKIP_WAITING":
      self.skipWaiting();
      break;
    // The page compares this with its own build to tell a newer deploy from the one it already shows.
    case "GET_VERSION":
      reply(VERSION);
      break;
    case "SET_USER":
      answer(setUser(validUser(data.user)).then(() => true));
      break;
    case "FORGET_USER":
      answer(forgetUser().then(() => true));
      break;
    // "Try again" on a kept page: the next load asks the network first.
    case "RETRY_NETWORK":
      state.troubleAt = 0;
      reply(true);
      break;
    case "OFFLINE_STATUS":
      answer(offlineStatus(data.user));
      break;
    case "SAVE_GAME":
      answer(saveGame(data));
      break;
    case "REFRESH_SAVED":
      answer(refreshSaved(data.user, data.dpr).then(() => true));
      break;
  }
});

// ---- Notifications --------------------------------------------------------------------------------------------

/**
 * A push's notification, from the JSON the news job sends ({title, body, url, tag}; src/features/push/payload.ts).
 * A push that isn't JSON still shows something: browsers expect a notification for every push.
 */
function notificationFrom(data) {
  let payload = {};
  try {
    payload = data ? data.json() : {};
  } catch {
    payload = { body: data?.text() };
  }
  const url = typeof payload.url === "string" && payload.url.startsWith("/") ? payload.url : "/";
  return {
    title: typeof payload.title === "string" && payload.title ? payload.title : "NBA Journalist Insight",
    options: {
      body: typeof payload.body === "string" ? payload.body : "",
      tag: typeof payload.tag === "string" ? payload.tag : undefined,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url },
    },
  };
}

/** Where a tapped notification goes: its page on this site, else Today. */
function urlOfNotification(notification, origin) {
  const path = notification?.data?.url;
  const url = new URL(typeof path === "string" && path.startsWith("/") ? path : "/", origin);
  return url.origin === origin ? url.href : `${origin}/`;
}

/** Opens `url` in the app's window if one is open (focusing it), else in a new one. */
async function openUrl(url) {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
  if (open) {
    await open.focus();
    return open.navigate ? open.navigate(url) : open;
  }
  return self.clients.openWindow(url);
}

self.addEventListener("push", (event) => {
  const { title, options } = notificationFrom(event.data);
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openUrl(urlOfNotification(event.notification, self.location.origin)));
});

self.addEventListener("fetch", (event) => {
  const strategy = strategyFor(event.request, self.location.origin);
  if (strategy === "static") event.respondWith(cacheFirst(event.request));
  else if (strategy === "page") event.respondWith(handlePage(event));
  else if (strategy === "data") event.respondWith(handleData(event));
  else if (strategy === "action") event.respondWith(handleAction(event));
  else if (strategy === "image") event.respondWith(handleImage(event));
  else if (strategy === "signout") event.respondWith(handleSignOut(event));
});

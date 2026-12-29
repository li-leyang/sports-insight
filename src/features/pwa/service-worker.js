/* The installed app's service worker, served at /sw.js by src/app/sw.js/route.ts with the deploy's version.
 *
 * It keeps the site live: pages, data, sign-in, server actions and Supabase all go to the network as if it
 * weren't here. It only adds two things:
 *   1. Hashed build files (/_next/static/...) come from a cache once fetched, so the app opens fast.
 *      They never change under one name, so they can't go stale.
 *   2. When a page can't be reached at all (no connection), it shows a small offline page in her language,
 *      kept from the last install, instead of the browser's error.
 * Signed-in pages are never stored, so nothing private stays on the phone and nothing can show stale.
 *   3. Notifications (src/features/push): a push shows the brief's notification, and tapping it opens the story,
 *      in the app's window if one is open.
 *
 * Each deploy serves a new version of this file, which the page notices (see service-worker-updates.tsx).
 * The new worker waits until the page tells it to take over, then removes the old offline pages.
 * A new worker that is waiting when a page just loaded from the network takes over at once: that page is
 * already the new deploy.
 * Plain script (no imports or build step), so it runs as served.
 */

const VERSION = "__APP_VERSION__";
const LOCALES = ["en", "zh"];
const DEFAULT_LOCALE = "en";
const LOCALE_COOKIE = "si-locale";
const STATIC_CACHE = "static";
const OFFLINE_CACHE = `offline-${VERSION}`;
/** The build files of a few deploys; the oldest go first. */
const STATIC_LIMIT = 400;

const offlinePath = (locale) => `/${locale}/offline`;

/**
 * What to do with a request: "static" (cache first), "page" (network, else the offline page) or "network"
 * (leave it alone). Anything that isn't a plain GET to this site is left alone: server actions are POSTs,
 * and Supabase is another origin.
 */
function strategyFor(request, origin) {
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== origin) return "network";
  if (request.headers.get("next-action") || request.headers.has("range")) return "network";
  if (url.pathname.startsWith("/_next/static/")) return "static";
  if (request.mode === "navigate") return "page";
  return "network";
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
          if (await assets.match(path)) return;
          const asset = await fetch(path);
          if (asset.ok) await assets.put(path, asset);
        }),
      );
    }),
  );
}

async function trimStatic() {
  const cache = await caches.open(STATIC_CACHE);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - STATIC_LIMIT)).map((key) => cache.delete(key)));
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") await cache.put(request, response.clone());
  return response;
}

async function savedLocale() {
  try {
    return (await self.cookieStore?.get(LOCALE_COOKIE))?.value;
  } catch {
    return undefined;
  }
}

async function networkOrOffline(event) {
  try {
    // A page Chrome started loading before the worker woke up.
    return (await event.preloadResponse) ?? (await fetch(event.request));
  } catch (error) {
    const locale = localeFor(new URL(event.request.url).pathname, await savedLocale());
    const offline = await caches.match(offlinePath(locale), { cacheName: OFFLINE_CACHE });
    if (offline) return offline;
    throw error;
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(precacheOffline());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((name) => name !== STATIC_CACHE && name !== OFFLINE_CACHE).map((name) => caches.delete(name)),
      );
      await trimStatic();
      // Page loads start while the worker is still waking up.
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
  // The page compares this with its own build to tell a newer deploy from the one it already shows.
  if (event.data?.type === "GET_VERSION") event.ports[0]?.postMessage(VERSION);
});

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
  else if (strategy === "page") event.respondWith(networkOrOffline(event));
});

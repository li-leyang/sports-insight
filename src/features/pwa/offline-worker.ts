"use client";

/**
 * Talking to the service worker about offline mode (src/features/pwa/service-worker.js has the other side).
 * Everything here is a no-op where there is no worker (development, or a browser without one).
 */

/** The worker's caches of kept pages, one per account: the same prefix as PAGES_PREFIX in the worker. */
export const PAGES_CACHE_PREFIX = "pages-";

/** One page a saved game keeps, and whether it is kept now. */
interface SavedPage {
  key: string;
  saved: boolean;
}

export interface SavedGame {
  label: string;
  tipOff: number;
  savedAt: number;
  /** Every page came in. */
  complete: boolean;
  pages: SavedPage[];
}

export interface OfflineStatus {
  games: Record<string, SavedGame>;
  /** Games being saved now. */
  jobs: Record<string, { done: number; total: number }>;
}

/** What the worker tells open pages while it saves a game. */
export type SaveEvent =
  | { type: "offline-progress"; game: string; done: number; total: number }
  | { type: "offline-saved"; game: string; ok: boolean };

const supported = () => typeof navigator !== "undefined" && "serviceWorker" in navigator;

/** The worker in charge, once there is one (at most `waitMs`). */
async function activeWorker(waitMs: number): Promise<ServiceWorker | undefined> {
  if (!supported()) return undefined;
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), waitMs)),
  ]);
  return registration?.active ?? undefined;
}

/** Sends the worker a message and waits for its answer (undefined without a worker, or after `timeoutMs`). */
export async function askWorker<T>(message: { type: string } & Record<string, unknown>, timeoutMs = 5000) {
  const worker = await activeWorker(timeoutMs);
  if (!worker) return undefined;
  return new Promise<T | undefined>((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(undefined), timeoutMs);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      resolve(event.data as T);
    };
    worker.postMessage(message, [channel.port2]);
  });
}

/** Whether this browser can keep pages for offline (a worker runs this page or is about to). */
export async function canSaveOffline(): Promise<boolean> {
  return (await activeWorker(3000)) !== undefined && "caches" in window;
}

/** Listens for the worker's progress on saving games; returns the unsubscribe. */
export function onSaveEvents(listener: (event: SaveEvent) => void): () => void {
  if (!supported()) return () => {};
  const onMessage = (event: MessageEvent) => {
    const data = event.data as SaveEvent | undefined;
    if (data?.type === "offline-progress" || data?.type === "offline-saved") listener(data);
  };
  navigator.serviceWorker.addEventListener("message", onMessage);
  return () => navigator.serviceWorker.removeEventListener("message", onMessage);
}

/**
 * Wipes every kept page: the worker forgets who was signed in (and wipes them), or, when it doesn't answer, the
 * caches go from here. Called when she signs out and whenever the sign-in page shows.
 */
export async function clearOfflineData(): Promise<void> {
  // With no worker running the page, there is none to ask (and none to wait for).
  const running = supported() && navigator.serviceWorker.controller !== null;
  const done = running && (await askWorker<boolean>({ type: "FORGET_USER" }, 1500).catch(() => undefined));
  if (done || typeof caches === "undefined") return;
  const names = await caches.keys().catch(() => [] as string[]);
  await Promise.all(names.filter((name) => name.startsWith(PAGES_CACHE_PREFIX)).map((name) => caches.delete(name)));
}

"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether the page works offline right now: the phone has no connection, or the page is a copy the service worker
 * kept (src/features/pwa/service-worker.js marks those with `data-offline-saved` on <html>, the time it was
 * saved). A kept copy counts as offline even when the connection is back: what it shows may be old, so anything
 * that writes waits for a fresh load ("Try again" in the banner).
 */
export interface OfflineState {
  offline: boolean;
  /** When the page on screen was saved, for a kept copy (ISO time). */
  savedAt?: string;
  /** The phone reports a connection (it may still not work). */
  online: boolean;
}

const SERVER: OfflineState = { offline: false, online: true };
let snapshot: OfflineState = SERVER;

function read(): OfflineState {
  const savedAt = document.documentElement.dataset.offlineSaved || undefined;
  const online = navigator.onLine;
  const offline = !online || savedAt !== undefined;
  if (snapshot.offline !== offline || snapshot.savedAt !== savedAt || snapshot.online !== online) {
    snapshot = { offline, savedAt, online };
  }
  return snapshot;
}

function subscribe(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/** The offline state, for components (the server and hydration see "online"). */
export function useOffline(): OfflineState {
  return useSyncExternalStore(subscribe, read, () => SERVER);
}

/** The same, outside React: timers and effects that would ask the server check this first. */
export function isOffline(): boolean {
  return typeof window !== "undefined" && read().offline;
}

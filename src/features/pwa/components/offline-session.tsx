"use client";

import { useEffect } from "react";
import { askWorker } from "../offline-worker";

/**
 * Tells the service worker who is signed in (a hash of the account, see offline-bundle.ts), so it keeps pages
 * for her alone, and, online, asks it to save again what has gone stale: saved games from an older deploy, or
 * hours old before the game.
 */
export function OfflineSession({ userKey }: { userKey: string }) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    const refresh = () => {
      if (navigator.onLine) void askWorker({ type: "REFRESH_SAVED", user: userKey, dpr: devicePixelRatio }, 300_000);
    };
    void askWorker({ type: "SET_USER", user: userKey }, 10_000).then((done) => done && refresh());
    window.addEventListener("online", refresh);
    return () => window.removeEventListener("online", refresh);
  }, [userKey]);
  return null;
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { isOffline } from "@/features/pwa/offline-status";

/** How often the open tab reads its games again: a game moves to On now at tip-off, and its score moves. */
const EVERY_MS = 60_000;

/**
 * Keeps the Post-game tab current while it is open, and at once when it comes back into view. Not offline: a
 * refresh that can't reach the server reloads the page, which a kept copy would answer again and again.
 */
export function TabRefresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (!isOffline()) router.refresh();
    };
    const timer = setInterval(refresh, EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);
  return null;
}

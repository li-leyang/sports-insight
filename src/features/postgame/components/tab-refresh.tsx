"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** How often the open tab reads its games again: a game moves to On now at tip-off, and its score moves. */
const EVERY_MS = 60_000;

/** Keeps the Post-game tab current while it is open, and at once when it comes back into view. */
export function TabRefresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);
  return null;
}

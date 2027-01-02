"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { isOffline } from "@/features/pwa/offline-status";

const COOKIE = "si-tz";

function saveTimeZone(tz: string) {
  document.cookie = `${COOKIE}=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
}

/** Saves the device time zone so "today" on the server matches her phone, even when traveling. */
export function TimeZoneSync() {
  const router = useRouter();
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const saved = document.cookie.match(/(?:^|; )si-tz=([^;]*)/)?.[1];
    if (tz && decodeURIComponent(saved ?? "") !== tz) {
      saveTimeZone(tz);
      // Offline the next page load has it: a refresh that can't reach the server would reload this one.
      if (!isOffline()) router.refresh();
    }
  }, [router]);
  return null;
}

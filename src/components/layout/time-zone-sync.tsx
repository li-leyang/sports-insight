"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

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
      router.refresh();
    }
  }, [router]);
  return null;
}

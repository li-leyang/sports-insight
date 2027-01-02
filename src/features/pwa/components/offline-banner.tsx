"use client";

import { RotateCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { useOffline } from "../offline-status";
import { savedAtLabel } from "../offline-time";
import { askWorker } from "../offline-worker";

/**
 * Says the app is offline, above every signed-in page: on a kept copy, when it was saved (with "Try again" once
 * the phone has a connection); on a live page, that writing and saving wait for the connection.
 */
export function OfflineBanner() {
  const { t, locale } = useI18n();
  const { offline, savedAt, online } = useOffline();
  if (!offline) return null;
  const text = savedAt
    ? // The time never breaks across lines ("1:28 AM").
      t("offline.bannerSaved", { time: savedAtLabel(new Date(savedAt), new Date(), locale).replace(/\s/g, "\u00a0") })
    : t("offline.bannerLive");
  async function retry() {
    await askWorker({ type: "RETRY_NETWORK" }, 1000);
    window.location.reload();
  }
  return (
    <div
      role="status"
      className="mb-4 flex min-h-12 items-center gap-3 rounded-2xl bg-gold-400/10 py-2 pr-2 pl-4 text-sm font-medium text-gold-400 ring-1 ring-gold-400/25"
    >
      <WifiOff className="size-4 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1 py-1 text-balance">{text}</p>
      {savedAt && online && (
        <Button type="button" size="sm" variant="secondary" onClick={() => void retry()} className="shrink-0">
          <RotateCw className="size-4" aria-hidden />
          {t("common.tryAgain")}
        </Button>
      )}
    </div>
  );
}

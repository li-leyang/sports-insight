"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { intlLocale } from "@/i18n/config";
import { isOffline } from "@/features/pwa/offline-status";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { BUSY_WAIT_MS, canRefreshManually, isStale } from "../freshness";
import { dateTimeFormat } from "@/lib/intl";

type Phase = "idle" | "updating" | "failed";

/**
 * Asks the server to refresh the brief: `ran` when it did, not when another run is going or just ran; `disabled`
 * when this server may not write the brief (no BRIEF_WRITE_TOKEN), so there is nothing to wait for.
 */
async function refresh(manual: boolean): Promise<{ ran: boolean; ok: boolean; disabled?: boolean } | undefined> {
  try {
    const res = await fetch("/api/brief/refresh", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ manual }),
    });
    return res.ok ? ((await res.json()) as { ran: boolean; ok: boolean; disabled?: boolean }) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * When the brief was last read, and a button to read it again. Opening Today with a brief older than five minutes
 * starts a refresh in the background: the stored brief shows at once, "Updating…" while it runs, and the fresh
 * stories swap in when it is done. Same width either way, so nothing moves.
 */
export function BriefFreshness({
  updatedAt,
  timeZone,
  className,
}: {
  updatedAt?: string;
  /** Her zone, the one the server formats in too: the browser's own may differ, and the time must not change on hydration. */
  timeZone: string;
  className?: string;
}) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [reloading, startReload] = useTransition();
  const lastManual = useRef(0);

  const run = async (manual: boolean) => {
    setPhase("updating");
    const result = await refresh(manual);
    if (!result) {
      setPhase("failed");
      return;
    }
    if (result.disabled) {
      setPhase("idle");
      return;
    }
    if (!result.ran) await new Promise((resolve) => setTimeout(resolve, manual ? 0 : BUSY_WAIT_MS));
    // A run where a source failed still brought the others up to date (the schedule's history says which).
    setPhase("idle");
    startReload(() => router.refresh());
  };

  useEffect(() => {
    // Once per page view, after the first paint; the button is for more. Not offline, or on a copy kept for
    // offline: that page stays as it was saved.
    if (!isStale(updatedAt, Date.now()) || isOffline()) return;
    const timer = setTimeout(() => void run(false), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const busy = phase === "updating" || reloading;
  const time = updatedAt
    ? dateTimeFormat(intlLocale[locale], { hour: "numeric", minute: "2-digit", timeZone }).format(new Date(updatedAt))
    : undefined;
  const label = busy
    ? t("brief.updating")
    : phase === "failed"
      ? t("brief.refreshFailed")
      : time
        ? t("brief.updatedAt", { time })
        : "";
  return (
    <div className={cn("flex items-center gap-1.5 text-xs text-white/50", className)}>
      <span
        aria-live="polite"
        className="min-w-[7.5rem] truncate text-right"
        title={phase === "failed" ? label : undefined}
      >
        {phase === "failed" ? t("brief.updatedAt", { time: time ?? "-" }) : label}
      </span>
      <button
        type="button"
        onClick={() => {
          if (busy || !canRefreshManually(lastManual.current, Date.now())) return;
          lastManual.current = Date.now();
          void run(true);
        }}
        disabled={busy}
        aria-label={t("brief.refresh")}
        title={t("brief.refresh")}
        className="grid size-8 shrink-0 place-items-center rounded-full text-white/55 hover:bg-white/[0.08] hover:text-white disabled:opacity-60"
      >
        <RefreshCw className={cn("size-4", busy && "animate-spin")} aria-hidden />
      </button>
    </div>
  );
}

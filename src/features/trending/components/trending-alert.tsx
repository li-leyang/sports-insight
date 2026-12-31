"use client";

import { Bell, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { TrendingAlertItem } from "@/app/api/trending/route";
import { useI18n } from "@/i18n/client";
import { localePath } from "@/i18n/paths";
import { PLATFORMS, type PlatformId } from "../platforms";
import { hasStore, remember, unseen } from "../seen";

/** How often the lists are checked while the app is open. They change by the minute; this is plenty. */
const POLL_MS = 3 * 60 * 1000;
/** Sent when a notifications panel opens, so the toast steps aside. */
export const PANEL_OPENED = "notifications-opened";
/** How long a toast stays up. */
const TOAST_MS = 12_000;

/**
 * What the alert last found on the hot lists, shared by the notification bells (src/features/notifications, one
 * in each header) and the one toast that polls for it.
 */
let found: TrendingAlertItem[] = [];
const listeners = new Set<() => void>();
const NONE: TrendingAlertItem[] = [];
function setFound(items: TrendingAlertItem[]) {
  found = items;
  listeners.forEach((l) => l());
}
function subscribeFound(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/** The NBA entries the alert last found on the general hot lists. */
export function useTrendingAlerts(): TrendingAlertItem[] {
  return useSyncExternalStore(
    subscribeFound,
    () => found,
    () => NONE,
  );
}

/**
 * Checks the hot lists while the app is open, and raises a toast when an NBA entry reaches one. Mounted once
 * in the shell. The first visit in a browser only takes note of what is already there. Reaching the Trending
 * page, by the toast or any other way, puts the toast away for good.
 */
export function TrendingToast() {
  const { locale, t } = useI18n();
  const href = localePath(locale, "/trending");
  const onPage = usePathname() === href;
  const [toast, setToast] = useState<{ first: TrendingAlertItem; more: number }>();
  // Adjusted while rendering, not in an effect, so it never shows for a frame on the way out.
  if (onPage && toast) setToast(undefined);

  const check = useCallback(async () => {
    const res = await fetch("/api/trending", { cache: "no-store" }).catch(() => undefined);
    if (!res?.ok) return;
    const { items: now } = (await res.json()) as { items: TrendingAlertItem[] };
    setFound(now);
    const firstVisit = !hasStore("announced");
    const fresh = unseen(
      "announced",
      now.map((i) => i.key),
    ).filter((k) => unseen("seen", [k]).length > 0);
    remember(
      "announced",
      now.map((i) => i.key),
    );
    if (firstVisit || fresh.length === 0 || window.location.pathname === href) return;
    setToast({ first: now.find((i) => i.key === fresh[0])!, more: fresh.length - 1 });
  }, [href]);

  useEffect(() => {
    // Not on a timer of its own: the first check runs once the page is idle, then every few minutes while visible.
    const first = setTimeout(check, 1500);
    const timer = setInterval(() => document.visibilityState === "visible" && check(), POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [check]);

  useEffect(() => {
    const close = () => setToast(undefined);
    window.addEventListener(PANEL_OPENED, close);
    return () => window.removeEventListener(PANEL_OPENED, close);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(undefined), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const platform = toast && PLATFORMS[toast.first.platform as PlatformId];
  if (!toast || !platform) return null;
  return (
    <div
      role="status"
      className="fixed top-[calc(4.5rem+env(safe-area-inset-top))] right-[calc(0.75rem+env(safe-area-inset-right))] left-[calc(0.75rem+env(safe-area-inset-left))] z-50 flex items-start gap-3 rounded-2xl bg-ink-900 p-4 shadow-[var(--shadow-glow)] ring-1 ring-white/10 lg:top-20 lg:right-10 lg:left-auto lg:w-96"
    >
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-court-500/15 text-court-300">
        <Bell className="size-4" />
      </span>
      <Link href={href} onClick={() => setToast(undefined)} className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-xs text-white/55">
          {t("notifications.trending", { platform: platform.name[locale] })}
        </span>
        <span className="line-clamp-2 font-medium">{toast.first.title}</span>
        {toast.more > 0 && <span className="text-xs text-white/45">{t("trending.alert.more", { n: toast.more })}</span>}
      </Link>
      <button
        type="button"
        onClick={() => setToast(undefined)}
        aria-label={t("trending.alert.dismiss")}
        className="-m-1 grid size-8 shrink-0 place-items-center rounded-full text-white/45 hover:bg-white/10 hover:text-white"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}

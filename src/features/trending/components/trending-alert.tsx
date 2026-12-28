"use client";

import { Flame, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { TrendingAlertItem } from "@/app/api/trending/route";
import { useI18n } from "@/i18n/client";
import { localePath } from "@/i18n/paths";
import { cn } from "@/lib/cn";
import { PLATFORMS, type PlatformId } from "../platforms";
import { hasStore, remember, subscribe, unseen } from "../seen";

/** How often the lists are checked while the app is open. They change by the minute; this is plenty. */
const POLL_MS = 3 * 60 * 1000;
/** How long a toast stays up. */
const TOAST_MS = 12_000;

/**
 * What the alert last found on the hot lists, shared by the Trending buttons (one in each header) and the
 * one toast that polls for it.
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

/** How many entries found on the lists this browser hasn't seen on the Trending page yet. */
function useUnseen(): number {
  const items = useSyncExternalStore(
    subscribeFound,
    () => found,
    () => NONE,
  );
  // Count again when the Trending page marks entries seen, here or in another tab.
  const keys = items.map((i) => i.key).join("\n");
  return useSyncExternalStore(
    subscribe,
    () => (keys ? unseen("seen", keys.split("\n")).length : 0),
    () => 0,
  );
}

/** The Trending button in a top bar, with how many NBA entries on the hot lists the reader hasn't seen yet. */
export function TrendingButton() {
  const { locale, t } = useI18n();
  const href = localePath(locale, "/trending");
  const onPage = usePathname() === href;
  const count = useUnseen();
  const shown = onPage ? 0 : count;
  return (
    <Link
      href={href}
      aria-label={shown ? t("trending.alert.button", { n: shown }) : t("trending.title")}
      title={t("trending.title")}
      className={cn(
        "relative grid size-10 place-items-center rounded-full transition",
        onPage ? "bg-white/10 text-court-400" : "text-white/65 hover:bg-white/10 hover:text-white",
      )}
    >
      <Flame className="size-5" />
      {shown > 0 && (
        <span className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1 text-[11px] leading-none font-semibold text-white tabular-nums ring-2 ring-ink-950">
          {shown > 9 ? "9+" : shown}
        </span>
      )}
    </Link>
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
    if (!toast) return;
    const timer = setTimeout(() => setToast(undefined), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const platform = toast && PLATFORMS[toast.first.platform as PlatformId];
  if (!toast || !platform) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-3 top-[4.5rem] z-50 flex items-start gap-3 rounded-2xl bg-ink-900 p-4 shadow-[var(--shadow-glow)] ring-1 ring-white/10 lg:inset-x-auto lg:top-20 lg:right-10 lg:w-96"
    >
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-red-500/15 text-red-400">
        <Flame className="size-4" />
      </span>
      <Link href={href} onClick={() => setToast(undefined)} className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-xs text-white/55">{t("trending.alert.title", { platform: platform.name[locale] })}</span>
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

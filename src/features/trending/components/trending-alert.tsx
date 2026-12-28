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
 * The Trending button in the top bar, with how many NBA entries on the hot lists the reader hasn't seen yet, and
 * a toast when one reaches a list while the app is open. The first visit in a browser only takes note of what
 * is already there.
 */
export function TrendingAlert() {
  const { locale, t } = useI18n();
  const pathname = usePathname();
  const href = localePath(locale, "/trending");
  const [items, setItems] = useState<TrendingAlertItem[]>([]);
  const [toast, setToast] = useState<{ first: TrendingAlertItem; more: number }>();

  // Count again when the Trending page marks entries seen, here or in another tab.
  const keys = items.map((i) => i.key).join("\n");
  const count = useSyncExternalStore(
    subscribe,
    () => (keys ? unseen("seen", keys.split("\n")).length : 0),
    () => 0,
  );

  const check = useCallback(async () => {
    const res = await fetch("/api/trending", { cache: "no-store" }).catch(() => undefined);
    if (!res?.ok) return;
    const { items: now } = (await res.json()) as { items: TrendingAlertItem[] };
    setItems(now);
    const firstVisit = !hasStore("announced");
    const fresh = unseen(
      "announced",
      now.map((i) => i.key),
    ).filter((k) => unseen("seen", [k]).length > 0);
    remember(
      "announced",
      now.map((i) => i.key),
    );
    if (firstVisit || fresh.length === 0) return;
    setToast({ first: now.find((i) => i.key === fresh[0])!, more: fresh.length - 1 });
  }, []);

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

  const onPage = pathname === href;
  const shown = onPage ? 0 : count;
  const platform = toast && PLATFORMS[toast.first.platform as PlatformId];

  return (
    <>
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
      {toast && platform && !onPage && (
        <div
          role="status"
          className="fixed inset-x-3 top-[4.5rem] z-50 flex items-start gap-3 rounded-2xl bg-ink-900 p-4 shadow-[var(--shadow-glow)] ring-1 ring-white/10 lg:inset-x-auto lg:top-20 lg:right-10 lg:w-96"
        >
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-red-500/15 text-red-400">
            <Flame className="size-4" />
          </span>
          <Link href={href} onClick={() => setToast(undefined)} className="grid min-w-0 flex-1 gap-0.5">
            <span className="text-xs text-white/55">
              {t("trending.alert.title", { platform: platform.name[locale] })}
            </span>
            <span className="line-clamp-2 font-medium">{toast.first.title}</span>
            {toast.more > 0 && (
              <span className="text-xs text-white/45">{t("trending.alert.more", { n: toast.more })}</span>
            )}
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
      )}
    </>
  );
}

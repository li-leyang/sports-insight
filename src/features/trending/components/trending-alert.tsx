"use client";

import { Bell, Flame, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { TrendingAlertItem } from "@/app/api/trending/route";
import { useI18n } from "@/i18n/client";
import { localePath } from "@/i18n/paths";
import { cn } from "@/lib/cn";
import { PLATFORMS, type PlatformId } from "../platforms";
import { hasStore, remember, subscribe, unseen } from "../seen";

/** How often the lists are checked while the app is open. They change by the minute; this is plenty. */
const POLL_MS = 3 * 60 * 1000;
/** Sent when a notifications panel opens, so the toast steps aside. */
const PANEL_OPENED = "notifications-opened";
/** How long a toast stays up. */
const TOAST_MS = 12_000;

/**
 * What the alert last found on the hot lists, shared by the notification bells (one in each header) and the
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

function useFound(): TrendingAlertItem[] {
  return useSyncExternalStore(
    subscribeFound,
    () => found,
    () => NONE,
  );
}

/** The keys among `keys` neither seen on the Trending page nor read in the panel, as one string to compare. */
function useUnread(keys: string[]): Set<string> {
  const joined = keys.join("\n");
  // Recomputed when either store changes, here or in another tab.
  const unread = useSyncExternalStore(
    subscribe,
    () => (joined ? unseen("read", unseen("seen", joined.split("\n"))).join("\n") : ""),
    () => "",
  );
  return new Set(unread ? unread.split("\n") : []);
}

/**
 * The notifications bell in a top bar: how many are unread, and a panel listing them. For now they are the
 * NBA stories new on the general hot lists, each saying where and what. Opening the panel marks them read.
 */
export function NotificationBell() {
  const { locale, t } = useI18n();
  const href = localePath(locale, "/trending");
  const pathname = usePathname();
  const items = useFound();
  const unread = useUnread(items.map((i) => i.key));
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  // Leaving the page (a link in the panel, or any other) closes it; adjusted while rendering, not in an effect.
  const [at, setAt] = useState(pathname);
  if (at !== pathname) {
    setAt(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    // The panel has what the toast says; one is enough.
    window.dispatchEvent(new Event(PANEL_OPENED));
    const outside = (e: PointerEvent) => !panel.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      // Read once the panel closes, so they stay marked new while she looks.
      remember(
        "read",
        items.map((i) => i.key),
      );
    };
  }, [open, items]);

  // On the Trending page she sees the lists, so nothing stays unread there: the page and this alert read the lists
  // at different moments, and an entry the alert found that the page's read missed would otherwise keep the badge.
  const onPage = pathname === href;
  useEffect(() => {
    if (onPage && items.length)
      remember(
        "read",
        items.map((i) => i.key),
      );
  }, [onPage, items]);

  const count = unread.size;
  // Unread first, each group in the lists' order.
  const listed = [...items].sort((a, b) => Number(unread.has(b.key)) - Number(unread.has(a.key)));
  return (
    <div ref={panel} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={count ? t("notifications.button", { n: count }) : t("notifications.title")}
        title={t("notifications.title")}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "relative grid size-10 place-items-center rounded-full transition",
          open ? "bg-white/10 text-white" : "text-white/65 hover:bg-white/10 hover:text-white",
        )}
      >
        <Bell className="size-5" />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1 text-[11px] leading-none font-semibold text-snow tabular-nums ring-2 ring-ink-950">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={t("notifications.title")}
          className="fixed top-[calc(4.5rem+env(safe-area-inset-top))] right-[calc(0.75rem+env(safe-area-inset-right))] left-[calc(0.75rem+env(safe-area-inset-left))] z-50 grid max-h-[70dvh] grid-rows-[auto_1fr] overflow-hidden rounded-2xl bg-ink-900 shadow-[var(--shadow-glow)] ring-1 ring-white/10 sm:absolute sm:top-12 sm:right-0 sm:left-auto sm:w-96"
        >
          <div className="flex items-center justify-between gap-3 border-b border-white/5 px-4 py-3">
            <h2 className="font-semibold">{t("notifications.title")}</h2>
            <Link href={href} className="text-sm font-medium text-court-300 hover:text-court-400">
              {t("notifications.allTrending")}
            </Link>
          </div>
          {listed.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-white/45">{t("notifications.none")}</p>
          ) : (
            <ul className="overflow-y-auto p-1.5">
              {listed.map((item) => {
                const platform = PLATFORMS[item.platform as PlatformId];
                const isNew = unread.has(item.key);
                return (
                  <li key={item.key}>
                    <Link href={href} className="flex items-start gap-3 rounded-xl px-2.5 py-2.5 hover:bg-white/[0.06]">
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-red-500/15 text-red-400">
                        <Flame className="size-4" />
                      </span>
                      <span className="grid min-w-0 flex-1 gap-0.5">
                        <span className="flex items-center gap-1.5 text-xs text-white/50">
                          <span
                            aria-hidden
                            className="size-1.5 shrink-0 rounded-full ring-1 ring-white/15"
                            style={{ backgroundColor: platform?.color }}
                          />
                          {t("notifications.trending", { platform: platform?.name[locale] ?? item.platform })}
                        </span>
                        <span className={cn("line-clamp-2 text-sm", isNew ? "font-semibold" : "text-white/70")}>
                          {item.title}
                        </span>
                      </span>
                      {isNew && (
                        <span
                          aria-label={t("notifications.unread")}
                          className="mt-2 size-2 shrink-0 rounded-full bg-red-500"
                        />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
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

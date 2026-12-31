"use client";

import { AlertTriangle, Bell, Flame, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PANEL_OPENED } from "@/features/trending/components/trending-alert";
import { useI18n } from "@/i18n/client";
import { localePath } from "@/i18n/paths";
import { cn } from "@/lib/cn";
import { inFrozenOrder, orderItems } from "../order";
import type { NotificationItem, NotificationSource } from "../types";
import { markRead, useNotificationItems, useUnread } from "../use-notifications";

/** How long the pointer rests on an item before it counts as read, so sweeping across the list reads nothing. */
const HOVER_MS = 300;
/** How long an item stays in view on a touch screen before it counts as read. */
const IN_VIEW_MS = 1000;
/** How much of an item must show to count as in view. */
const IN_VIEW_SHARE = 0.75;

const sourceIcon: Record<NotificationSource, LucideIcon> = { trending: Flame, weather: AlertTriangle };

function iconTone(item: NotificationItem): string {
  if (item.level === "warning") return "bg-gold-400/15 text-gold-400";
  if (item.level === "severe" || item.source === "trending") return "bg-red-500/15 text-red-400";
  return "bg-sky-400/15 text-sky-400";
}

/**
 * The notifications bell in a top bar: how many are unread, and a panel listing them, unread first. An item is
 * read once the mouse rests on it, it is tapped or focused, or, on a touch screen, it has been in view in the open
 * list for a moment; its dot goes and the count drops at once, on every device she uses. The list holds its order
 * while open, so an item read under the pointer stays where it is.
 */
export function NotificationBell() {
  const { locale, t } = useI18n();
  const href = localePath(locale, "/trending");
  const pathname = usePathname();
  const items = useNotificationItems();
  const unread = useUnread(items.map((i) => i.key));
  const [open, setOpen] = useState(false);
  // The order the list opened in, kept while it is open.
  const [frozen, setFrozen] = useState<string[]>([]);
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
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
    };
  }, [open]);

  // On a touch screen there is no hover: an item read is one that has been in view for a moment.
  useEffect(() => {
    const root = list.current;
    if (!open || !root || !window.matchMedia("(hover: none)").matches) return;
    const timers = new Map<Element, ReturnType<typeof setTimeout>>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const key = (entry.target as HTMLElement).dataset.key;
          clearTimeout(timers.get(entry.target));
          timers.delete(entry.target);
          if (key && entry.intersectionRatio >= IN_VIEW_SHARE)
            timers.set(
              entry.target,
              setTimeout(() => markRead([key]), IN_VIEW_MS),
            );
        }
      },
      { root, threshold: [0, IN_VIEW_SHARE, 1] },
    );
    root.querySelectorAll("[data-key][data-unread]").forEach((el) => observer.observe(el));
    return () => {
      observer.disconnect();
      timers.forEach(clearTimeout);
    };
  }, [open, unread]);

  const toggle = () => {
    if (!open) setFrozen(orderItems(items, unread).map((i) => i.key));
    setOpen(!open);
  };

  const count = unread.size;
  const listed = open ? inFrozenOrder(items, frozen) : orderItems(items, unread);
  return (
    <div ref={panel} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={count ? t("notifications.button", { n: count }) : t("notifications.title")}
        title={t("notifications.title")}
        onClick={toggle}
        className={cn(
          "relative grid size-10 place-items-center rounded-full transition",
          open ? "bg-white/10 text-white" : "text-white/65 hover:bg-white/10 hover:text-white",
        )}
      >
        <Bell className="size-5" />
        {count > 0 && (
          <span
            data-badge
            className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1 text-[11px] leading-none font-semibold text-snow tabular-nums ring-2 ring-ink-950"
          >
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
          <div className="flex items-center gap-3 border-b border-white/5 py-2 pr-2 pl-4">
            <h2 className="mr-auto font-semibold">{t("notifications.title")}</h2>
            {count > 0 && (
              <button
                type="button"
                onClick={() => markRead([...unread], true)}
                className="rounded-full px-2 py-1.5 text-sm font-medium text-white/60 hover:bg-white/[0.06] hover:text-white"
              >
                {t("notifications.markAllRead")}
              </button>
            )}
            <Link
              href={href}
              className="rounded-full px-2 py-1.5 text-sm font-medium text-court-300 hover:bg-white/[0.06] hover:text-court-400"
            >
              {t("notifications.allTrending")}
            </Link>
          </div>
          {listed.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-white/45">{t("notifications.none")}</p>
          ) : (
            <ul ref={list} className="overflow-y-auto overscroll-contain p-1.5">
              {listed.map((item) => (
                <li key={item.key}>
                  <NotificationRow item={item} isNew={unread.has(item.key)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function NotificationRow({ item, isNew }: { item: NotificationItem; isNew: boolean }) {
  const { t } = useI18n();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const Icon = sourceIcon[item.source];
  const soon = () => {
    clearTimeout(timer.current);
    if (isNew) timer.current = setTimeout(() => markRead([item.key]), HOVER_MS);
  };
  const cancel = () => clearTimeout(timer.current);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Link
      href={item.href}
      data-key={item.key}
      data-unread={isNew || undefined}
      onPointerEnter={(e) => e.pointerType === "mouse" && soon()}
      onPointerLeave={cancel}
      onFocus={(e) => e.currentTarget.matches(":focus-visible") && soon()}
      onBlur={cancel}
      onClick={() => markRead([item.key], true)}
      className="flex items-start gap-3 rounded-xl px-2.5 py-2.5 hover:bg-white/[0.06]"
    >
      <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-full", iconTone(item))}>
        <Icon className="size-4" />
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        {item.detail && (
          <span className="flex items-center gap-1.5 text-xs text-white/50">
            {item.accent && (
              <span
                aria-hidden
                className="size-1.5 shrink-0 rounded-full ring-1 ring-white/15"
                style={{ backgroundColor: item.accent }}
              />
            )}
            {item.detail}
          </span>
        )}
        <span className={cn("line-clamp-2 text-sm transition-colors", isNew ? "font-semibold" : "text-white/70")}>
          {item.title}
        </span>
        {item.body && <span className="line-clamp-2 text-xs text-white/55">{item.body}</span>}
      </span>
      {/* Always there, so reading an item doesn't shift its text; only its color goes. */}
      <span
        aria-label={isNew ? t("notifications.unread") : undefined}
        role={isNew ? "img" : undefined}
        data-dot={isNew || undefined}
        className={cn("mt-2 size-2 shrink-0 rounded-full transition-colors", isNew ? "bg-red-500" : "bg-transparent")}
      />
    </Link>
  );
}

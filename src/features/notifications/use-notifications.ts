"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { PLATFORMS, type PlatformId } from "@/features/trending/platforms";
import { useTrendingAlerts } from "@/features/trending/components/trending-alert";
import { unseen } from "@/features/trending/seen";
import { useI18n } from "@/i18n/client";
import { localePath } from "@/i18n/paths";
import { markNotificationsRead } from "./actions";
import { createReadStore } from "./read-store";
import type { NotificationItem } from "./types";

/** Tells the app's other tabs which keys were just read, so their dots go too. */
const CHANNEL = "notification-reads";

/** The keys among these she has read, from /api/notification-reads (a route: it doesn't queue behind actions). */
async function readKeys(keys: string[]): Promise<string[]> {
  const res = await fetch("/api/notification-reads", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ keys }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Could not read notifications (${res.status})`);
  return ((await res.json()) as { read: string[] }).read;
}

const store = createReadStore({ load: readKeys, save: markNotificationsRead });
let channel: BroadcastChannel | undefined;

function tabs(): BroadcastChannel | undefined {
  if (typeof BroadcastChannel === "undefined") return undefined;
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (e: MessageEvent<string[]>) => Array.isArray(e.data) && store.learn(e.data);
  }
  return channel;
}

/**
 * Marks notifications read here, in her other tabs, and on the server: at once with `now` (she tapped or
 * clicked), else with the others read in the next moment (hovered, scrolled into view).
 */
export function markRead(keys: readonly string[], now = false) {
  const fresh = keys.filter((k) => store.get(k) !== true);
  if (!fresh.length) return;
  store.mark(fresh, now);
  tabs()?.postMessage(fresh);
}

/** The unread keys among `keys`; keys still being asked about are in neither list. */
export function useUnread(keys: readonly string[]): ReadonlySet<string> {
  const joined = keys.join("\n");
  const version = useSyncExternalStore(store.subscribe, store.version, () => -1);
  useEffect(() => {
    tabs();
    if (joined) store.want(joined.split("\n"));
  }, [joined]);
  return useMemo(() => {
    void version; // recomputed on every change to the store
    return new Set(joined ? joined.split("\n").filter((k) => store.get(k) === false) : []);
  }, [joined, version]);
}

/**
 * NBA entries new on the general hot lists. On the Trending page she sees the lists, so nothing stays unread there:
 * the page and the alert read the lists at different moments, and an entry the alert found that the page's read
 * missed would otherwise keep its dot. An entry already seen on the page in this browser is read too.
 */
function useTrendingNotifications(): NotificationItem[] {
  const { locale, t } = useI18n();
  const found = useTrendingAlerts();
  const href = localePath(locale, "/trending");
  const onPage = usePathname() === href;
  const items = useMemo(
    () =>
      found.map((i): NotificationItem => {
        const platform = PLATFORMS[i.platform as PlatformId];
        return {
          key: `trending:${i.key}`,
          source: "trending",
          title: i.title,
          detail: t("notifications.trending", { platform: platform?.name[locale] ?? i.platform }),
          accent: platform?.color,
          href,
        };
      }),
    [found, href, locale, t],
  );
  useEffect(() => {
    const read = onPage ? found : found.filter((i) => unseen("seen", [i.key]).length === 0);
    markRead(read.map((i) => `trending:${i.key}`));
  }, [found, onPage]);
  return items;
}

/**
 * Every source's notifications, in the sources' order. To add a source, write a hook returning its items
 * (keys prefixed with the source) and list it here.
 */
export function useNotificationItems(): NotificationItem[] {
  const trending = useTrendingNotifications();
  return trending;
}

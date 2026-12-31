/**
 * The order of the bell's list, and how it holds still while the list is open. Pure functions, unit tested in
 * tests/unit/notifications.test.ts.
 */
import type { NotificationItem } from "./types";

const levelRank = (item: NotificationItem) => (item.level === "severe" ? 0 : item.level === "warning" ? 1 : 2);

/** Unread first, then severe before warnings before the rest, each group in its sources' own order. */
export function orderItems(items: NotificationItem[], unread: ReadonlySet<string>): NotificationItem[] {
  return items
    .map((item, i) => ({ item, i }))
    .sort(
      (a, b) =>
        Number(unread.has(b.item.key)) - Number(unread.has(a.item.key)) ||
        levelRank(a.item) - levelRank(b.item) ||
        a.i - b.i,
    )
    .map(({ item }) => item);
}

/**
 * The items in a frozen order (the keys as they were listed when the list opened), so an item read under the
 * pointer doesn't jump away from it. Items that arrive while it is open go after the rest, in their own order.
 */
export function inFrozenOrder(items: NotificationItem[], frozen: readonly string[]): NotificationItem[] {
  const at = new Map(frozen.map((key, i) => [key, i]));
  return items
    .map((item, i) => ({ item, rank: at.get(item.key) ?? frozen.length + i }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item);
}

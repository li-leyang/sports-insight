import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inFrozenOrder, orderItems } from "@/features/notifications/order";
import { createReadStore, READ_BATCH } from "@/features/notifications/read-store";
import type { NotificationItem } from "@/features/notifications/types";

const item = (key: string, extra: Partial<NotificationItem> = {}): NotificationItem => ({
  key,
  source: "trending",
  title: key,
  href: "/en/trending",
  ...extra,
});

describe("orderItems", () => {
  it("puts unread first, then severe before warnings before the rest, each group in source order", () => {
    const items = [
      item("a"),
      item("w1", { source: "weather", level: "warning" }),
      item("b"),
      item("s1", { source: "weather", level: "severe" }),
      item("s2", { source: "weather", level: "severe" }),
    ];
    expect(orderItems(items, new Set(["b", "w1", "s2"])).map((i) => i.key)).toEqual(["s2", "w1", "b", "s1", "a"]);
  });
});

describe("inFrozenOrder", () => {
  it("keeps the order the list opened in, and puts newcomers last in their own order", () => {
    const items = [item("new1"), item("b"), item("a"), item("new2")];
    expect(inFrozenOrder(items, ["a", "gone", "b"]).map((i) => i.key)).toEqual(["a", "b", "new1", "new2"]);
  });
});

describe("createReadStore", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("knows nothing until the server answers, then knows each key read or unread", async () => {
    const load = vi.fn(async (keys: string[]) => keys.filter((k) => k === "a"));
    const store = createReadStore({ load, save: vi.fn() });
    const changes = vi.fn();
    store.subscribe(changes);
    store.want(["a", "b", "a"]);
    store.want(["b"]); // already being asked about
    expect(store.get("a")).toBeUndefined();
    await vi.runAllTimersAsync();
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith(["a", "b"]);
    expect([store.get("a"), store.get("b")]).toEqual([true, false]);
    expect(changes).toHaveBeenCalled();
    store.want(["a", "b"]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("asks in batches the server takes", async () => {
    const load = vi.fn<(keys: string[]) => Promise<string[]>>(async () => []);
    const store = createReadStore({ load, save: vi.fn() });
    store.want(Array.from({ length: READ_BATCH * 2 + 1 }, (_, i) => `k${i}`));
    await vi.runAllTimersAsync();
    expect(load.mock.calls.map(([keys]) => keys.length)).toEqual([READ_BATCH, READ_BATCH, 1]);
  });

  it("marks read at once and saves the marks together shortly after", async () => {
    const save = vi.fn(async () => {});
    const store = createReadStore({ load: async () => [], save, saveDelayMs: 250 });
    const before = store.version();
    store.mark(["a"]);
    store.mark(["b", "a"]);
    expect(store.get("a")).toBe(true);
    expect(store.version()).toBeGreaterThan(before);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(250);
    expect(save).toHaveBeenCalledExactlyOnceWith(["a", "b"]);
    // Read already: nothing to save again.
    store.mark(["a"]);
    await vi.runAllTimersAsync();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("saves at once a mark she made on purpose, with the ones waiting", async () => {
    const save = vi.fn(async () => {});
    const store = createReadStore({ load: async () => [], save, saveDelayMs: 250 });
    store.mark(["hovered"]);
    store.mark(["tapped"], true);
    expect(save).toHaveBeenCalledExactlyOnceWith(["hovered", "tapped"]);
    // The waiting save has nothing left to send.
    await vi.runAllTimersAsync();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("keeps a key read that was marked while the server was being asked about it", async () => {
    let answer: (keys: string[]) => void = () => {};
    const store = createReadStore({
      load: () => new Promise((resolve) => (answer = resolve)),
      save: async () => {},
    });
    store.want(["a"]);
    store.mark(["a"]);
    answer([]);
    await vi.runAllTimersAsync();
    expect(store.get("a")).toBe(true);
  });

  it("shows keys unread when the server can't say, and saves marks again after a failed save", async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    const store = createReadStore({ load: async () => Promise.reject(new Error("down")), save });
    store.want(["a"]);
    await vi.runAllTimersAsync();
    expect(store.get("a")).toBe(false);
    store.mark(["a"]);
    await vi.runAllTimersAsync();
    store.mark(["b"]);
    await vi.runAllTimersAsync();
    expect(save).toHaveBeenLastCalledWith(["a", "b"]);
  });

  it("learns another tab's reads without saving them again", async () => {
    const save = vi.fn();
    const store = createReadStore({ load: async () => [], save });
    store.learn(["a"]);
    await vi.runAllTimersAsync();
    expect(store.get("a")).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });
});

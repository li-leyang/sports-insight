/**
 * Which notifications she has read, kept per person on the server (`notification_reads`, migration 0027) and
 * mirrored here so a dot goes the moment an item is read: marking is local at once and saved in the background,
 * in batches. Keys not yet asked about count as neither read nor unread, so the badge never shows a number
 * that then drops. Framework-free, unit tested in tests/unit/notifications.test.ts.
 */

/** The most keys sent to the server in one call (the server takes no more). */
export const READ_BATCH = 50;

export interface ReadStore {
  /** True read, false unread, undefined while it isn't known yet. */
  get(key: string): boolean | undefined;
  /** Asks the server about the keys not known or being asked about yet. */
  want(keys: readonly string[]): void;
  /**
   * Marks keys read now, and saves them shortly after with any others read meanwhile; `now` saves at once (a
   * tap or a click, which may well take her to another page).
   */
  mark(keys: readonly string[], now?: boolean): void;
  /** Marks keys read that were saved somewhere else (another tab), without saving them again. */
  learn(keys: readonly string[]): void;
  /** Changes on every update, for `useSyncExternalStore`. */
  version(): number;
  subscribe(onChange: () => void): () => void;
}

export function createReadStore({
  load,
  save,
  saveDelayMs = 250,
}: {
  /** The keys among these that the server has as read. */
  load: (keys: string[]) => Promise<string[]>;
  save: (keys: string[]) => Promise<void>;
  saveDelayMs?: number;
}): ReadStore {
  const state = new Map<string, boolean>();
  const asking = new Set<string>();
  const unsaved = new Set<string>();
  const listeners = new Set<() => void>();
  let version = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const changed = () => {
    version++;
    listeners.forEach((l) => l());
  };

  const chunks = (keys: string[]) =>
    Array.from({ length: Math.ceil(keys.length / READ_BATCH) }, (_, i) =>
      keys.slice(i * READ_BATCH, (i + 1) * READ_BATCH),
    );

  const flush = async () => {
    timer = undefined;
    const keys = [...unsaved];
    unsaved.clear();
    for (const batch of chunks(keys)) {
      try {
        await save(batch);
      } catch {
        // Offline or signed out: they stay read here, and go with the next save.
        batch.forEach((k) => unsaved.add(k));
      }
    }
  };

  const setRead = (keys: readonly string[]) => {
    let any = false;
    for (const key of keys) {
      if (state.get(key) === true) continue;
      state.set(key, true);
      any = true;
    }
    return any;
  };

  return {
    get: (key) => state.get(key),
    want(keys) {
      const fresh = [...new Set(keys)].filter((k) => !state.has(k) && !asking.has(k));
      for (const batch of chunks(fresh)) {
        batch.forEach((k) => asking.add(k));
        load(batch)
          .then(
            (read) => new Set(read),
            // The server can't say: show them unread rather than not at all.
            () => new Set<string>(),
          )
          .then((read) => {
            // A key marked read while it was being asked about stays read.
            for (const k of batch) {
              asking.delete(k);
              if (!state.has(k)) state.set(k, read.has(k));
            }
            changed();
          });
      }
    },
    mark(keys, now = false) {
      const fresh = keys.filter((k) => state.get(k) !== true);
      if (!setRead(fresh)) return;
      fresh.forEach((k) => unsaved.add(k));
      if (now) {
        clearTimeout(timer);
        void flush();
      } else timer ??= setTimeout(flush, saveDelayMs);
      changed();
    },
    learn(keys) {
      if (setRead(keys)) changed();
    },
    version: () => version,
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
  };
}

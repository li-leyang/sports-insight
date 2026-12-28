/**
 * What the reader has already seen of the hot lists, kept in this browser: the entries shown on the Trending
 * page (`seen`), those read in the notifications panel (`read`), and those a toast has already announced
 * (`announced`), so nothing is announced twice. Keys are dropped after three days; by then an entry is long
 * off its list.
 */
export type SeenStore = "seen" | "read" | "announced";

const KEEP_MS = 3 * 24 * 60 * 60 * 1000;
const EVENT = "trending-seen";
const storageKey = (store: SeenStore) => `trending:${store}`;

function read(store: SeenStore): Record<string, number> | undefined {
  try {
    const raw = window.localStorage.getItem(storageKey(store));
    return raw ? (JSON.parse(raw) as Record<string, number>) : undefined;
  } catch {
    return undefined;
  }
}

/** Whether this browser has kept the store before: on a first visit, nothing is announced. */
export function hasStore(store: SeenStore): boolean {
  return read(store) !== undefined;
}

/** The keys not in the store yet, in their order. */
export function unseen(store: SeenStore, keys: string[]): string[] {
  const known = read(store) ?? {};
  return keys.filter((k) => !(k in known));
}

export function remember(store: SeenStore, keys: string[]) {
  const now = Date.now();
  const kept = Object.fromEntries(Object.entries(read(store) ?? {}).filter(([, at]) => now - at < KEEP_MS));
  for (const k of keys) kept[k] ??= now;
  try {
    window.localStorage.setItem(storageKey(store), JSON.stringify(kept));
  } catch {
    // Private mode or a full store: alerts just come back next time.
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Calls `onChange` when the stores change, in this tab or another. */
export function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

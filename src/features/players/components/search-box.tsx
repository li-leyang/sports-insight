"use client";

import { Search, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useDeferredValue, useEffect, useId, useState } from "react";
import { useI18n } from "@/i18n/client";
import { localePath } from "@/i18n/paths";
import { cn } from "@/lib/cn";
import { searchFormer } from "../actions";
import { searchEntries, type SearchEntry } from "../search";

/** Current players and teams, loaded once per locale after the page shows (see /api/search-index). */
const indexes = new Map<string, Promise<SearchEntry[]>>();
function loadIndex(locale: string): Promise<SearchEntry[]> {
  let index = indexes.get(locale);
  if (!index) {
    index = fetch(`/api/search-index?locale=${locale}`)
      .then((res) => (res.ok ? (res.json() as Promise<{ entries: SearchEntry[] }>) : Promise.reject(res.status)))
      .then((body) => body.entries);
    // A failed load is tried again by the next search box.
    index.catch(() => indexes.delete(locale));
    indexes.set(locale, index);
  }
  return index;
}

export function SearchBox({ autoFocus = false }: { autoFocus?: boolean }) {
  const { locale, t } = useI18n();
  const [query, setQuery] = useState("");
  // Undefined until the index arrives: until then nothing is "not found".
  const [entries, setEntries] = useState<SearchEntry[]>();
  useEffect(() => {
    let live = true;
    loadIndex(locale).then(
      (loaded) => live && setEntries(loaded),
      () => live && setEntries([]),
    );
    return () => {
      live = false;
    };
  }, [locale]);
  const deferred = useDeferredValue(query);
  // Former players live on the server; their matches join the current ones as they arrive.
  const [former, setFormer] = useState<{ query: string; entries: SearchEntry[] }>({ query: "", entries: [] });
  useEffect(() => {
    const q = deferred.trim();
    if (q.length < 2) return;
    let live = true;
    const timer = setTimeout(() => {
      searchFormer(q, locale).then(
        (found) => live && setFormer({ query: q, entries: found }),
        () => {},
      );
    }, 150);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [deferred, locale]);
  const formerMatches = former.query && deferred.trim().startsWith(former.query) ? former.entries : [];
  const results = searchEntries([...(entries ?? []), ...formerMatches], deferred);
  const listId = useId();

  return (
    <div className="relative">
      <div className="flex h-16 items-center gap-3 rounded-full glass px-5 focus-within:ring-2 focus-within:ring-court-400/60">
        <Search className="size-6 shrink-0 text-white/50" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("explore.searchPlaceholder")}
          aria-label={t("today.quickSearch")}
          aria-controls={listId}
          autoFocus={autoFocus}
          className="h-full w-0 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-white/40 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="grid size-9 place-items-center rounded-full text-white/60 hover:bg-white/10"
            aria-label={t("common.close")}
          >
            <X className="size-5" />
          </button>
        )}
      </div>

      {deferred.trim() && (entries || results.length > 0) && (
        <div
          id={listId}
          className="absolute inset-x-0 top-[calc(100%+0.5rem)] z-20 overflow-hidden rounded-3xl bg-ink-900/90 glass"
        >
          {results.length === 0 ? (
            <p className="p-5 text-white/55">{t("explore.noResults", { q: deferred.trim() })}</p>
          ) : (
            <ul className="max-h-[60vh] overflow-y-auto p-2">
              {results.map((r) => (
                <li key={`${r.kind}-${r.id}`}>
                  <Link
                    href={localePath(locale, `/${r.kind === "team" ? "teams" : "players"}/${r.id}`)}
                    className="flex items-center gap-3 rounded-2xl p-2.5 transition hover:bg-white/8"
                  >
                    <span
                      className={cn(
                        "relative size-12 shrink-0 overflow-hidden",
                        r.kind === "player" ? "rounded-full bg-white/8" : "",
                      )}
                    >
                      {r.image && (
                        <Image
                          src={r.image}
                          alt=""
                          fill
                          sizes="48px"
                          className={r.kind === "player" ? "object-cover object-top" : "object-contain p-1"}
                        />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{r.label}</span>
                      <span className="block truncate text-sm text-white/50">{r.detail}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

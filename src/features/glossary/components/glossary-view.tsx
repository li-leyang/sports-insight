"use client";

import { BookOpen, ChevronDown, Clapperboard, Languages, Search, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useId, useMemo, useState } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { useI18n } from "@/i18n/client";
import type { Locale } from "@/i18n/config";
import { cn } from "@/lib/cn";
import { ANIMATED_TERMS } from "../plays/ids";
import { indexGlossary, searchGlossary } from "../search";
import { GLOSSARY, GLOSSARY_CATEGORIES, type GlossaryCategory, type GlossaryTerm } from "../terms";
import { BoardPlaceholder } from "./board-layout";

/** The tactic board and its diagrams load only when a term's diagram is opened. */
const loadBoard = () => import("./tactic-board");
const TacticBoard = dynamic(() => loadBoard().then((m) => m.TacticBoard), {
  loading: function Loading() {
    const { t } = useI18n();
    return <BoardPlaceholder label={t("glossary.play.loading")} />;
  },
});

const index = indexGlossary(GLOSSARY);
const counts = Object.fromEntries(
  GLOSSARY_CATEGORIES.map((c) => [c, GLOSSARY.filter((term) => term.category === c).length]),
) as Record<GlossaryCategory, number>;

export interface GlossaryQuery {
  q: string;
  category?: GlossaryCategory;
  /** Show the other language's explanation under each term. */
  both: boolean;
}

/** Keeps the search in the address bar, so a search can be shared or reloaded, without a navigation. */
function writeUrl({ q, category, both }: GlossaryQuery) {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (category) params.set("cat", category);
  if (both) params.set("both", "1");
  const search = params.toString();
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${search ? `?${search}` : ""}`);
}

/** Search box, category filter and the term list. Searching looks at both languages whatever the page language. */
export function GlossaryView({ initial }: { initial: GlossaryQuery }) {
  const { locale, t } = useI18n();
  const [query, setQuery] = useState(initial);
  const update = (next: Partial<GlossaryQuery>) => {
    const merged = { ...query, ...next };
    setQuery(merged);
    writeUrl(merged);
  };

  const results = useMemo(() => {
    const found = searchGlossary(index, query.q);
    return query.category ? found.filter((term) => term.category === query.category) : found;
  }, [query.q, query.category]);
  const searching = query.q.trim() !== "";

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="grid grid-cols-1 gap-3">
        <label className="relative block">
          <span className="sr-only">{t("glossary.search")}</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-white/45"
          />
          <input
            type="search"
            value={query.q}
            onChange={(e) => update({ q: e.target.value })}
            placeholder={t("glossary.searchPlaceholder")}
            autoComplete="off"
            enterKeyHint="search"
            className="h-12 w-full rounded-2xl border border-white/10 bg-white/5 pr-12 pl-12 text-base text-white transition outline-none placeholder:text-white/35 focus:border-court-400/70 focus:bg-white/8 [&::-webkit-search-cancel-button]:hidden"
          />
          {query.q && (
            <button
              type="button"
              onClick={() => update({ q: "" })}
              aria-label={t("glossary.clear")}
              className="absolute top-1/2 right-1.5 grid size-10 -translate-y-1/2 place-items-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white"
            >
              <X className="size-[18px]" />
            </button>
          )}
        </label>
        <div
          role="group"
          aria-label={t("glossary.categories.label")}
          className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto [mask-image:linear-gradient(to_right,transparent,black_1rem,black_calc(100%-2rem),transparent)] px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:[mask-image:none] sm:px-0"
        >
          <Chip active={!query.category} onClick={() => update({ category: undefined })}>
            {t("glossary.all")} <span className="tabular opacity-60">{GLOSSARY.length}</span>
          </Chip>
          {GLOSSARY_CATEGORIES.map((c) => (
            <Chip key={c} active={query.category === c} onClick={() => update({ category: c })}>
              {t(`glossary.categories.${c}`)} <span className="tabular opacity-60">{counts[c]}</span>
            </Chip>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-white/50" aria-live="polite">
          {results.length === 1 ? t("glossary.countOne") : t("glossary.count", { n: results.length })}
        </p>
        <button
          type="button"
          aria-pressed={query.both}
          onClick={() => update({ both: !query.both })}
          className={cn(
            "flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition",
            query.both ? "bg-court-400/20 text-court-400" : "bg-white/[0.06] text-white/65 hover:text-white",
          )}
        >
          <Languages className="size-4" /> {t("glossary.both")}
        </button>
      </div>

      {results.length === 0 ? (
        <EmptyState
          icon={<BookOpen />}
          title={t("glossary.noResults", { q: query.q.trim() })}
          body={t("glossary.noResultsBody")}
        />
      ) : searching || query.category ? (
        <TermList terms={results} locale={locale} both={query.both} showCategory={!query.category} />
      ) : (
        GLOSSARY_CATEGORIES.map((c) => (
          <section key={c} aria-labelledby={`glossary-${c}`} className="grid grid-cols-1 gap-3">
            <h2 id={`glossary-${c}`} className="text-sm font-semibold tracking-wide text-white/60 uppercase">
              {t(`glossary.categories.${c}`)}
            </h2>
            <TermList terms={results.filter((term) => term.category === c)} locale={locale} both={query.both} />
          </section>
        ))
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition",
        active ? "bg-white text-ink-950" : "bg-white/[0.06] text-white/65 hover:text-white",
      )}
    >
      {children}
    </button>
  );
}

function TermList({
  terms,
  locale,
  both,
  showCategory = false,
}: {
  terms: GlossaryTerm[];
  locale: Locale;
  both: boolean;
  showCategory?: boolean;
}) {
  return (
    // Dense: an open diagram takes the whole row, and the next term fills the space it leaves beside the one before.
    <ul className="grid grid-cols-1 gap-3 lg:grid-flow-row-dense lg:grid-cols-2">
      {terms.map((term) => (
        <TermCard key={term.id} term={term} locale={locale} both={both} showCategory={showCategory} />
      ))}
    </ul>
  );
}

function TermCard({
  term,
  locale,
  both,
  showCategory,
}: {
  term: GlossaryTerm;
  locale: Locale;
  both: boolean;
  showCategory: boolean;
}) {
  const { t } = useI18n();
  const main = term[locale];
  const other = term[locale === "zh" ? "en" : "zh"];
  const animated = ANIMATED_TERMS.has(term.id);
  const [open, setOpen] = useState(false);
  const boardId = useId();
  return (
    <li
      id={term.id}
      className={cn("scroll-mt-24 rounded-[var(--radius-card)] glass p-4 sm:p-5", open && "lg:col-span-2")}
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h3 lang={locale === "zh" ? "zh-CN" : "en"} className="text-lg font-semibold">
          {main.term}
        </h3>
        <span lang={locale === "zh" ? "en" : "zh-CN"} className="text-sm text-white/50">
          {other.term}
        </span>
        {animated && (
          <span className="inline-flex items-center gap-1 self-center rounded-full bg-court-400/15 px-2 py-0.5 text-xs font-semibold text-court-300">
            <Clapperboard aria-hidden className="size-3.5" />
            {t("glossary.play.badge")}
          </span>
        )}
        {showCategory && (
          <span className="ml-auto rounded-full bg-white/[0.06] px-2.5 py-0.5 text-xs text-white/55">
            {t(`glossary.categories.${term.category}`)}
          </span>
        )}
      </div>
      <p lang={locale === "zh" ? "zh-CN" : "en"} className="mt-2 text-pretty text-white/80">
        {main.definition}
      </p>
      {both && (
        <p
          lang={locale === "zh" ? "en" : "zh-CN"}
          className="mt-2 border-t border-white/[0.06] pt-2 text-sm text-pretty text-white/55"
        >
          {other.definition}
        </p>
      )}
      {term.aliases && term.aliases.length > 0 && (
        <p className="mt-2 text-xs text-white/40">
          {t("glossary.aliases")} {term.aliases.join(" · ")}
        </p>
      )}
      {animated && (
        <>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={boardId}
            onClick={() => setOpen(!open)}
            // Starts fetching the board as soon as she points at the button.
            onPointerEnter={() => void loadBoard()}
            onFocus={() => void loadBoard()}
            className="mt-3 -mb-1 -ml-2 flex h-11 items-center gap-1.5 rounded-full px-2 pr-3 text-sm font-semibold text-court-300 transition hover:bg-court-400/10"
          >
            <ChevronDown aria-hidden className={cn("size-4 transition-transform", open && "rotate-180")} />
            {open ? t("glossary.play.hide") : t("glossary.play.show")}
          </button>
          <div id={boardId} className={open ? "mt-3" : "hidden"}>
            {open && <TacticBoard termId={term.id} />}
          </div>
        </>
      )}
    </li>
  );
}

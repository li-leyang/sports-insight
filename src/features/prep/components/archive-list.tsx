"use client";

import { Archive, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { matchesQuery } from "../tab-model";

export interface ArchiveSide {
  name: string;
  logo?: string;
  score?: number;
  /** False for the side that lost, so the winner stands out. */
  winner?: boolean;
}

/** One finished game in an archive (her preps, or her post-game interview), ready to show. */
interface ArchiveItem {
  gameId: string;
  /** What it opens: the newest finished prep, or the interview. */
  href: string;
  /** "28" and "Sun" (or "周日"). */
  day: string;
  weekday: string;
  /** Away, then home; absent when ESPN no longer knows the game. */
  sides?: [ArchiveSide, ArchiveSide];
  /** For a game ESPN no longer knows. */
  title?: string;
  /** "Final" or "Final/OT". */
  result: string;
  /** Under the result: "2 preps", "6 question sets". */
  detail: string;
  /** Team names in both languages, nicknames and abbreviations, already normalized for search. */
  keys: string;
}

export interface ArchiveGroup {
  /** "December 2026" / "2026年12月". */
  label: string;
  items: ArchiveItem[];
}

const searchBox =
  "h-12 w-full rounded-2xl border border-white/10 bg-white/5 pr-4 pl-11 text-base text-white placeholder:text-white/35 transition outline-none focus:border-court-400/70 focus:bg-white/8";

function Side({ side }: { side: ArchiveSide }) {
  return (
    <span className={cn("flex min-w-0 items-center gap-2", side.winner === false ? "text-white/50" : "text-white")}>
      <span className="grid size-6 shrink-0 place-items-center rounded-md bg-snow/90 p-0.5">
        <TeamLogo src={side.logo} name={side.name} size={20} />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{side.name}</span>
      {side.score !== undefined && <span className="shrink-0 text-sm font-bold tabular">{side.score}</span>}
    </span>
  );
}

function Row({ item }: { item: ArchiveItem }) {
  return (
    <li>
      <Link
        href={item.href}
        className="flex h-[4.5rem] items-center gap-3 rounded-2xl px-3 transition hover:bg-white/[0.06] sm:gap-4"
      >
        <span className="grid w-9 shrink-0 text-center leading-tight">
          <span className="text-lg font-bold tabular">{item.day}</span>
          <span className="text-[11px] text-white/45">{item.weekday}</span>
        </span>
        <span className="grid min-w-0 flex-1 gap-1">
          {item.sides ? (
            <>
              <Side side={item.sides[0]} />
              <Side side={item.sides[1]} />
            </>
          ) : (
            <span className="truncate text-sm font-semibold">{item.title}</span>
          )}
        </span>
        <span className="grid w-20 shrink-0 justify-items-end gap-1 text-right text-xs leading-4 sm:w-24">
          <span className="font-semibold text-white/65">{item.result}</span>
          <span className="whitespace-nowrap text-white/45">{item.detail}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-white/30" aria-hidden />
      </Link>
    </li>
  );
}

/**
 * An archive of finished games (her preps, or her post-game interviews), newest first by month, filtered as she
 * types a team. `empty` says what an empty one is; the prep archive's words by default.
 */
export function ArchiveList({ groups, empty }: { groups: ArchiveGroup[]; empty?: { title: string; body: string } }) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  if (groups.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<Archive />}
          title={empty?.title ?? t("prepTab.archiveEmptyTitle")}
          body={empty?.body ?? t("prepTab.archiveEmptyBody")}
        />
      </Card>
    );
  }
  const shown = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => matchesQuery(i.keys, deferred)) }))
    .filter((g) => g.items.length > 0);
  return (
    <div className="grid gap-5">
      <ArchiveSearch value={query} onChange={setQuery} />
      {shown.length === 0 ? (
        <p className="rounded-2xl bg-white/[0.04] px-4 py-6 text-center text-white/55">
          {t("prepTab.noMatch", { query: deferred.trim() })}
        </p>
      ) : (
        shown.map((group) => (
          <section key={group.label} aria-label={group.label}>
            <Card className="p-3 sm:p-4">
              <h2 className="mb-1 px-3 pt-1 text-sm font-semibold tracking-wide text-white/60 uppercase">
                {group.label}
              </h2>
              <ul className="grid">
                {group.items.map((item) => (
                  <Row key={item.gameId} item={item} />
                ))}
              </ul>
            </Card>
          </section>
        ))
      )}
    </div>
  );
}

function ArchiveSearch({ value, onChange }: { value?: string; onChange?: (v: string) => void }) {
  const { t } = useI18n();
  return (
    <label className="relative block max-w-md">
      <span className="sr-only">{t("prepTab.search")}</span>
      <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-white/40" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        disabled={!onChange}
        placeholder={t("prepTab.searchPlaceholder")}
        className={searchBox}
      />
    </label>
  );
}

/** The archive while it loads: the search box, a month and its rows, where the real ones go. */
export function ArchiveSkeleton() {
  return (
    <div className="grid gap-5" aria-busy>
      <ArchiveSearch />
      <Card className="p-3 sm:p-4">
        <div className="mb-1 flex h-6 items-center px-3 pt-1">
          <Skeleton className="h-4 w-32" />
        </div>
        <ul className="grid">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="flex h-[4.5rem] items-center gap-3 px-3 sm:gap-4">
              <Skeleton className="h-9 w-9 shrink-0" />
              <span className="grid flex-1 gap-1">
                <Skeleton className="h-6" />
                <Skeleton className="h-6" />
              </span>
              <Skeleton className="h-9 w-20 shrink-0 sm:w-24" />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { hasStore, remember, unseen } from "../seen";

/** A hot-list entry, written on the server in the reader's language. */
export interface TrendRow {
  key: string;
  rank: number;
  title: string;
  url: string;
  /** "1169万", "352 replies". */
  heat?: string;
  detail?: string;
  tags: { href: string; label: string; logo?: string }[];
}

const REFRESH_MS = 3 * 60 * 1000;

const NewKeys = createContext<ReadonlySet<string>>(new Set());

/**
 * Marks every entry on the page seen (clearing the alert badge) and remembers which were new, so they keep
 * their "New" mark while the page is open. A browser's first visit marks nothing new. Refreshes the lists
 * every few minutes while the page is visible.
 */
export function TrendingSeen({ keys, children }: { keys: string[]; children: ReactNode }) {
  const router = useRouter();
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const joined = keys.join("\n");

  useEffect(() => {
    const all = joined ? joined.split("\n") : [];
    const firstVisit = !hasStore("seen");
    const added = firstVisit ? [] : unseen("seen", all);
    remember("seen", all);
    // Reading the browser's store can only happen after the page is shown.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (added.length) setFresh((prev) => new Set([...prev, ...added]));
  }, [joined]);

  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === "visible" && router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [router]);

  return <NewKeys.Provider value={fresh}>{children}</NewKeys.Provider>;
}

export function TrendRows({ rows }: { rows: TrendRow[] }) {
  const { t } = useI18n();
  const fresh = useContext(NewKeys);
  return (
    <ol className="grid">
      {rows.map((r) => (
        <li
          key={r.key}
          className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2 border-t border-white/[0.06] py-2.5 sm:grid-cols-[2rem_minmax(0,1fr)_auto]"
        >
          <span className="pt-px text-sm text-white/40 tabular-nums">{r.rank}</span>
          <div className="grid min-w-0 gap-1">
            <a href={r.url} target="_blank" rel="noreferrer" className="group min-w-0 font-medium hover:text-court-300">
              {fresh.has(r.key) && (
                <span className="mr-1.5 inline-block rounded bg-red-500/15 px-1.5 py-px align-[1px] text-[11px] font-semibold text-red-400">
                  {t("trending.new")}
                </span>
              )}
              {r.title}
              <ArrowUpRight className="ml-1 inline size-3.5 align-[-2px] text-white/30 group-hover:text-court-300" />
            </a>
            {r.detail && <p className="line-clamp-1 text-xs text-white/45">{r.detail}</p>}
            {/* Phones show the heat with the tags, so the title has the width. */}
            {(r.tags.length > 0 || r.heat) && (
              <div className={cn("flex flex-wrap items-center gap-1.5", r.tags.length === 0 && "sm:hidden")}>
                {r.tags.map((tag) => (
                  <Link
                    key={tag.href}
                    href={tag.href}
                    className="inline-flex h-6 items-center gap-1 rounded-full bg-white/[0.06] px-2 text-xs text-white/70 hover:bg-white/10 hover:text-white"
                  >
                    {tag.logo && <TeamLogo src={tag.logo} name="" size={14} />}
                    {tag.label}
                  </Link>
                ))}
                {r.heat && <span className="text-xs text-white/45 tabular-nums sm:hidden">{r.heat}</span>}
              </div>
            )}
          </div>
          <span className="hidden pt-px text-right text-xs whitespace-nowrap text-white/45 tabular-nums sm:block">
            {r.heat}
          </span>
        </li>
      ))}
    </ol>
  );
}

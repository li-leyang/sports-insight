"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, Fragment, type ReactNode, useContext, useEffect, useState } from "react";
import { TeamLogo } from "@/features/teams/components/team-logo";
import { useI18n } from "@/i18n/client";
import { hasStore, remember, unseen } from "../seen";
import { isOffline } from "@/features/pwa/offline-status";

/** A hot-list entry, written on the server in the reader's language. */
export interface TrendRow {
  key: string;
  rank: number;
  title: string;
  url: string;
  /** "1169万", "352 replies". */
  heat?: string;
  detail?: string;
  /** Who: the teams and players it names. */
  tags: { href: string; label: string; logo?: string }[];
  /** When, where and how, from the game behind it. */
  story?: { when: string; where?: string; how?: string; lines: string[] };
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
    // Not offline: a refresh that can't reach the server reloads the page (src/features/pwa/offline-status.ts).
    const timer = setInterval(
      () => document.visibilityState === "visible" && !isOffline() && router.refresh(),
      REFRESH_MS,
    );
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
            <Facts row={r} />
          </div>
          <span className="hidden pt-px text-right text-xs whitespace-nowrap text-white/45 tabular-nums sm:block">
            {r.heat}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Who, when, where and how, under the headline (the what). Rows without facts are left out; phones show the
 * heat after the facts, so the headline has the width.
 */
function Facts({ row: r }: { row: TrendRow }) {
  const { t } = useI18n();
  const facts: [string, ReactNode][] = [];
  if (r.tags.length > 0)
    facts.push([
      t("trending.story.who"),
      <span key="who" className="flex flex-wrap gap-1.5">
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
      </span>,
    ]);
  if (r.story) {
    facts.push([t("trending.story.when"), r.story.when]);
    if (r.story.where) facts.push([t("trending.story.where"), r.story.where]);
    if (r.story.how)
      facts.push([
        t("trending.story.how"),
        <span key="how" className="grid gap-0.5">
          <span className="text-white/80">{r.story.how}</span>
          {r.story.lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>,
      ]);
  }
  if (facts.length === 0)
    return r.heat ? <p className="text-xs text-white/45 tabular-nums sm:hidden">{r.heat}</p> : null;
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 text-xs text-white/55">
      {facts.map(([label, value]) => (
        <Fragment key={label}>
          <dt className="text-white/35">{label}</dt>
          <dd className="min-w-0">{value}</dd>
        </Fragment>
      ))}
      {r.heat && <dd className="col-span-2 text-white/45 tabular-nums sm:hidden">{r.heat}</dd>}
    </dl>
  );
}

import { ArrowUpRight, ChevronDown, CircleHelp, Flame, Sparkles } from "lucide-react";
import Link from "next/link";
import { Card, CardHeader } from "@/components/ui/card";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { ShowMore } from "@/components/ui/show-more";
import { TeamLogo } from "@/features/teams/components/team-logo";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";

/** A trend as the page shows it, written on the server in the reader's language. */
export interface TopTrendRow {
  id: string;
  /** The hottest entry's words, as the list has them, and where it links. */
  title: string;
  url: string;
  /** Every list it is on: "虎扑 NBA #1 · 1.3万 回复". */
  places: { key: string; label: string; color: string }[];
  /** The other entries' own words, with their list. */
  also: { key: string; title: string; url: string; platform: string; color: string }[];
  /** What happened, by the model from the site's sources; `model` for the tooltip. */
  summary?: { text: string; model: string };
  /** Nothing in the site's sources explains it. */
  unclear?: boolean;
  tags: { href: string; label: string; logo?: string }[];
  /** Little news in it: shown, muted, at the end. */
  low: boolean;
}

/**
 * 重点热搜: the hot lists' NBA trends that matter, one row per thing that happened however many lists have it,
 * ranked (src/features/trending/digest.ts), the first few shown and the rest behind "show more", each with what
 * happened in a sentence or two.
 */
export function TopTrends({ top, rest, at, t }: { top: TopTrendRow[]; rest: TopTrendRow[]; at: string; t: Translate }) {
  const list = (rows: TopTrendRow[], start: number) => (
    <ol className="grid gap-x-8 lg:grid-cols-2">
      {rows.map((r, i) => (
        <TrendLine key={r.id} row={r} n={start + i + 1} t={t} />
      ))}
    </ol>
  );
  return (
    <Card role="region" aria-labelledby="top-trends" data-testid="top-trends">
      <CardHeader
        title={<span id="top-trends">{t("trending.top.title")}</span>}
        icon={<Flame className="size-4" />}
        stamp={<FreshnessStamp at={at} cadence="minutes" />}
      />
      <p className="-mt-2 mb-3 text-xs text-pretty text-white/45">{t("trending.top.note")}</p>
      {top.length === 0 ? (
        <p className="border-t border-white/[0.06] py-4 text-sm text-white/45">{t("trending.top.none")}</p>
      ) : (
        <ShowMore
          rest={rest.length ? list(rest, top.length) : undefined}
          more={t("trending.top.more", { n: rest.length })}
          less={t("common.showLess")}
          gap="gap-3"
        >
          {list(top, 0)}
        </ShowMore>
      )}
    </Card>
  );
}

function TrendLine({ row: r, n, t }: { row: TopTrendRow; n: number; t: Translate }) {
  return (
    <li
      data-testid="top-trend"
      className={cn(
        "grid min-w-0 grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2 border-t border-white/[0.06] py-3 sm:grid-cols-[2rem_minmax(0,1fr)]",
        r.low && "opacity-70",
      )}
    >
      <span className="pt-px text-sm text-white/40 tabular-nums">{n}</span>
      <div className="grid min-w-0 content-start gap-1.5">
        <a href={r.url} target="_blank" rel="noreferrer" className="group min-w-0 font-medium hover:text-court-300">
          {r.title}
          <ArrowUpRight className="ml-1 inline size-3.5 align-[-2px] text-white/30 group-hover:text-court-300" />
        </a>
        <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-white/45 tabular-nums">
          {r.places.map((p) => (
            <span key={p.key} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span
                aria-hidden
                className="size-1.5 shrink-0 rounded-full ring-1 ring-white/15"
                style={{ backgroundColor: p.color }}
              />
              {p.label}
            </span>
          ))}
        </p>
        {r.summary ? (
          <p className="text-sm leading-relaxed text-pretty text-white/75" data-testid="trend-summary">
            <span
              className="mr-1.5 inline-flex items-center gap-1 rounded bg-court-500/15 px-1.5 py-px align-[1px] text-[11px] font-semibold text-court-300"
              title={r.summary.model}
            >
              <Sparkles className="size-3" aria-hidden />
              {t("trending.top.ai")}
            </span>
            {r.summary.text}
          </p>
        ) : r.unclear ? (
          <p className="flex items-start gap-1.5 text-xs leading-relaxed text-white/45" data-testid="trend-unclear">
            <CircleHelp className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {t("trending.top.unclear")}
          </p>
        ) : null}
        {r.also.length > 0 && (
          <details className="group/also text-xs text-white/50">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full select-none hover:text-white/75 [&::-webkit-details-marker]:hidden">
              {t("trending.top.also", { n: r.also.length })}
              <ChevronDown className="size-3 transition-transform group-open/also:rotate-180" aria-hidden />
            </summary>
            <ul className="mt-1.5 grid gap-1 border-l border-white/10 pl-2.5">
              {r.also.map((a) => (
                <li key={a.key} className="flex min-w-0 items-baseline gap-1.5">
                  <span
                    aria-hidden
                    className="size-1.5 shrink-0 translate-y-[-1px] rounded-full ring-1 ring-white/15"
                    style={{ backgroundColor: a.color }}
                  />
                  <a
                    href={a.url}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 text-white/65 hover:text-court-300"
                  >
                    <span className="text-white/40">{a.platform} · </span>
                    {a.title}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        )}
        {r.tags.length > 0 && (
          <span className="flex flex-wrap gap-1.5">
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
          </span>
        )}
      </div>
    </li>
  );
}

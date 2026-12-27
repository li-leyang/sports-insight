import Link from "next/link";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import type { SeasonPart } from "../api";
import { type StatWindow, WINDOWS } from "../model";

/** The label of a window: "Season" or "Last 10". */
export const windowLabel = (window: StatWindow, t: Translate) =>
  window === "season" ? t("statsView.season") : t("statsView.last", { n: window });

/** `?part=playoffs&last=10` with the other query parameters kept; defaults are left out. */
export function statsQuery(params: Record<string, string | undefined>, part: SeasonPart, window: StatWindow): string {
  const query = new URLSearchParams(
    Object.entries(params).filter(
      (e): e is [string, string] => e[1] !== undefined && e[0] !== "part" && e[0] !== "last",
    ),
  );
  if (part === "playoffs") query.set("part", "playoffs");
  if (window !== "season") query.set("last", window);
  const text = query.toString();
  return text ? `?${text}` : "?";
}

const pill = (on: boolean) =>
  cn(
    "shrink-0 rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap transition",
    on ? "bg-court-400 text-ink-950" : "bg-white/[0.06] text-white/70 hover:text-white",
  );

/**
 * Regular season or playoffs, and the season or the last 3/5/7/10/20 games, as links that keep the rest
 * of the page's query. Works without JavaScript.
 */
export function WindowPicker({
  part,
  window,
  params,
  playoffsLabel,
  t,
}: {
  part: SeasonPart;
  window: StatWindow;
  params: Record<string, string | undefined>;
  /** e.g. "2025-26 playoffs" before this season's playoffs start. */
  playoffsLabel?: string;
  t: Translate;
}) {
  return (
    <div className="flex max-w-full min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
      <nav aria-label={t("statsView.partLabel")} className="flex gap-1 rounded-full bg-white/[0.06] p-1">
        {(["regular", "playoffs"] as const).map((p) => (
          <Link
            key={p}
            href={statsQuery(params, p, window)}
            scroll={false}
            aria-current={p === part ? "page" : undefined}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition",
              p === part ? "bg-white text-ink-950" : "text-white/65 hover:text-white",
            )}
          >
            {p === "playoffs" && playoffsLabel ? playoffsLabel : t(`statsView.${p}`)}
          </Link>
        ))}
      </nav>
      <nav aria-label={t("statsView.windowLabel")} className="flex max-w-full min-w-0 flex-wrap gap-1.5">
        {WINDOWS.map((w) => (
          <Link
            key={w}
            href={statsQuery(params, part, w)}
            scroll={false}
            aria-current={w === window ? "page" : undefined}
            className={pill(w === window)}
          >
            {windowLabel(w, t)}
          </Link>
        ))}
      </nav>
    </div>
  );
}

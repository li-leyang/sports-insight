"use client";

import { RefreshCw, TriangleAlert } from "lucide-react";
import { useId, useSyncExternalStore } from "react";
import { intlLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { agoIn, agoText, type Cadence, dayText, exactText, isLate } from "@/lib/freshness";

const TICK = 30_000;
const subscribe = (onTick: () => void) => {
  const timer = setInterval(onTick, TICK);
  return () => clearInterval(timer);
};
/** The time, rounded to the tick, so React sees the same value until the next one. */
const clock = () => Math.floor(Date.now() / TICK) * TICK;

/**
 * Written into the server's HTML after the stamp: sets "3 min ago" (and the latest content's time) in the
 * browser as the HTML is read, before the first paint, where the server could only write the date. Without it
 * the text changes when React hydrates the stamp, which can be the moment she taps: a stamp that grows wraps its
 * header onto a second line, everything under it moves down, and the tap lands beside the link she aimed at.
 * React keeps the text (suppressHydrationWarning) and renders the same from the same clock.
 */
function inlineScript(entries: { id: string; at: string; template: string }[], tag: string, justNow: string) {
  const args = JSON.stringify([entries, tag, justNow]).replace(/</g, "\\u003c");
  return `(function(e,g,j){var f=${agoIn.toString()};var n=Math.floor(Date.now()/${TICK})*${TICK};e.forEach(function(x){var el=document.getElementById(x.id);if(el){var a=f(x.at,n,g);el.textContent=x.template.replace("{time}",a===undefined?j:a)}})}).apply(null,${args})`;
}

/** A day without a time (`YYYY-MM-DD`): known to the day only, so shown as a date in UTC, where it was written. */
const isDay = (at: string) => /^\d{4}-\d{2}-\d{2}$/.test(at);

export interface FreshnessStampProps {
  /** When the data was fetched from its source of truth: ISO, or `YYYY-MM-DD` when only the day is known. */
  at: string;
  /** How often it is meant to be refreshed; older than that, the stamp turns amber. */
  cadence: Cadence;
  /** The source, briefly: "ESPN", "Wikipedia". */
  source?: string;
  /** Copied by hand (implied by the `manual` cadence); for data that is never late, like announced cap lines. */
  byHand?: boolean;
  /** The last try to refresh it failed (it then shows amber whatever its age). */
  failed?: boolean;
  /** "Checked" instead of "Updated": the source was read and nothing had changed since `at`'s data. */
  verb?: "updated" | "checked";
  /**
   * With "checked": when the newest content found is from, e.g. "latest episode 3 hr ago", so a check that found
   * nothing new reads as fresh without passing old content off as new. `label` takes `{time}`.
   */
  latest?: { at: string; label: MessageKey };
  className?: string;
}

/**
 * When a card's numbers were fetched from their source: "Updated 3 min ago · ESPN" / "3分钟前更新 · ESPN", the
 * exact time and zone in the tooltip and for screen readers, counting on while the page is open. Late data (older
 * than its cadence allows) or a failed refresh shows amber, so stale numbers are never passed off as fresh.
 * Snapshots refreshed by hand say so. Small and muted, for the right side of a card header.
 */
export function FreshnessStamp({
  at,
  cadence,
  source,
  byHand,
  failed,
  verb = "updated",
  latest,
  className,
}: FreshnessStampProps) {
  const { locale, t } = useI18n();
  const id = useId();
  // The server renders the date; its inline script (below) and then React switch to "3 min ago", ticking every
  // 30 seconds.
  const now = useSyncExternalStore(subscribe, clock, () => undefined);
  const day = isDay(at);
  const iso = day ? `${at}T00:00:00Z` : at;
  const zone = day ? "UTC" : undefined;
  const when =
    now === undefined || day
      ? dayText(iso, locale, { timeZone: zone })
      : (agoText(iso, now, locale) ?? t("freshness.justNow"));
  const late = failed || (now !== undefined && isLate(iso, now, cadence));
  const exact = day ? dayText(iso, locale, { timeZone: zone, withYear: true }) : exactText(iso, locale);
  const manual = cadence === "manual" || byHand;
  const text = t(verb === "checked" ? "freshness.checked" : "freshness.updated", { time: when });
  const latestText =
    latest &&
    t(latest.label, {
      time:
        now === undefined ? dayText(latest.at, locale) : (agoText(latest.at, now, locale) ?? t("freshness.justNow")),
    });
  // In Chinese, a Latin name keeps a space from the characters around it ("从 ESPN 获取", "从维基百科获取").
  const named =
    source && locale === "zh"
      ? `${/^[A-Za-z0-9]/.test(source) ? " " : ""}${source}${/[A-Za-z0-9]$/.test(source) ? " " : ""}`
      : (source ?? "");
  const detail = [
    manual || source
      ? t(manual ? "freshness.exactManual" : "freshness.exactFrom", { time: exact, source: named })
      : t("freshness.exact", { time: exact }),
    failed ? t("freshness.failed") : late ? t("freshness.late") : undefined,
  ]
    .filter(Boolean)
    .join(" ");
  const Icon = late ? TriangleAlert : RefreshCw;
  // The texts that change once the clock is known: not a day's date, which reads the same everywhere.
  const relative = [
    ...(day
      ? []
      : [{ id: `${id}t`, at: iso, template: t(verb === "checked" ? "freshness.checked" : "freshness.updated") }]),
    ...(latest ? [{ id: `${id}l`, at: latest.at, template: ` · ${t(latest.label)}` }] : []),
  ];
  const script = relative.length > 0 ? inlineScript(relative, intlLocale[locale], t("freshness.justNow")) : undefined;
  return (
    <span
      // The exact time is in her time zone, which the server doesn't know: set once the page runs in her browser.
      title={now === undefined ? undefined : detail}
      data-freshness={late ? "late" : "ok"}
      className={cn(
        "inline-flex max-w-full min-w-0 items-center gap-1.5 text-xs leading-4 font-normal tracking-normal normal-case",
        late ? "text-amber-300/90" : "text-white/45",
        className,
      )}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      <span className="truncate">
        <time id={`${id}t`} dateTime={iso} suppressHydrationWarning>
          {text}
        </time>
        {latestText && (
          <span id={`${id}l`} suppressHydrationWarning>
            {` · ${latestText}`}
          </span>
        )}
        {(source || manual) && (
          <span aria-hidden>
            {" · "}
            {manual ? t("freshness.byHand", { source: source ?? "" }) : source}
          </span>
        )}
        {now !== undefined && <span className="sr-only">{`. ${detail}`}</span>}
      </span>
      {/* It runs from the server's HTML only: in the browser it is text/plain, as a soft navigation renders the
          times itself (React warns about scripts it renders, and wouldn't run them anyway). */}
      {script && (
        <script
          type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: script }}
        />
      )}
    </span>
  );
}

"use client";

import { CircleAlert, Globe, Loader2, RotateCw, Search, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { modelName } from "../provider";
import { WEB_CHECKS_PER_DAY, type WebCheckQuota } from "../quota";
import { tally, type CheckedClaim, type ClaimStatus, type Section, type Verification } from "../verify/types";
import { clockTime, hostOf } from "./format";
import { STATUS_STYLE } from "./status-style";
import { SearchSuggestions } from "./search-suggestions";

/** The web check as the page shows it: the saved result, the run in progress, and what can start one. */
export interface CheckView {
  verification?: Verification;
  /** The step running now. */
  phase?: "data" | "search";
  /** Why the last try didn't run, when it kept an earlier result. */
  error?: string;
  /** Starts a check (absent where the page can't run one, like the archive). */
  onCheck?: () => void;
  webChecks?: WebCheckQuota;
}

const ORDER: ClaimStatus[] = ["verified", "unverified", "conflict"];

/** A claim's status, as a pill: "已核实". */
function StatusPill({ status, n }: { status: ClaimStatus; n?: number }) {
  const { t } = useI18n();
  const { text, bg, Icon } = STATUS_STYLE[status];
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-semibold whitespace-nowrap",
        text,
        bg,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {n !== undefined && <span className="tabular">#{n}</span>}
      {t(`prep.check.status.${status}`)}
    </span>
  );
}

/** Counts by status, as small icons with numbers: for a section's header. */
export function SectionTally({ claims, section }: { claims: CheckedClaim[]; section: Section }) {
  const { t } = useI18n();
  const counts = tally(claims, section);
  if (!counts.verified && !counts.unverified && !counts.conflict) return null;
  return (
    <a
      href="#prep-check"
      aria-label={t("prep.check.tally", counts)}
      title={t("prep.check.tally", counts)}
      className="flex h-7 shrink-0 items-center gap-2 rounded-full bg-white/[0.05] px-2.5 text-xs font-semibold tabular transition hover:bg-white/10"
    >
      {ORDER.filter((s) => counts[s] > 0).map((s) => {
        const { text, Icon } = STATUS_STYLE[s];
        return (
          <span key={s} className={cn("flex items-center gap-0.5", text)}>
            <Icon className="size-3.5" aria-hidden />
            {counts[s]}
          </span>
        );
      })}
    </a>
  );
}

const offlineKey = (v: Verification) => v.offline ?? "error";

/** The line under the prep's status: whether it is fact-checked, how it came out, and a way to check it. */
export function CheckBar({ check, timeZone }: { check: CheckView; timeZone: string }) {
  const { t, locale } = useI18n();
  const v = check.verification;
  const action = check.onCheck && !check.phase && (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={check.onCheck}
      className="h-8 px-3 text-[13px] sm:ml-auto"
    >
      {v && v.state !== "failed" ? <RotateCw className="size-3.5" /> : <ShieldCheck className="size-4" />}
      {t(v && v.state !== "failed" ? "prep.check.again" : "prep.check.start")}
    </Button>
  );
  let body: ReactNode;
  if (check.phase) {
    body = (
      <>
        <Loader2 className="size-4 shrink-0 animate-spin text-sky-400" aria-hidden />
        <span>{t(`prep.check.running.${check.phase}`)}</span>
      </>
    );
  } else if (!v) {
    body = (
      <>
        <ShieldCheck className="size-4 shrink-0 text-white/45" aria-hidden />
        <span className="text-white/65">{t("prep.check.unchecked")}</span>
      </>
    );
  } else if (v.state === "failed") {
    body = (
      <>
        <CircleAlert className="size-4 shrink-0 text-rose-400" aria-hidden />
        <span className="text-rose-400">{failedText(t, v.error)}</span>
      </>
    );
  } else {
    const counts = tally(v.claims);
    body = (
      <>
        <ShieldCheck className="size-4 shrink-0 text-mint-400" aria-hidden />
        <a href="#prep-check" className="font-semibold text-white/85 underline-offset-2 hover:underline">
          {t("prep.check.title", { n: v.claims.length })}
        </a>
        <span className="flex flex-wrap items-center gap-1.5">
          {ORDER.map((s) => (
            <span
              key={s}
              className={cn(
                "inline-flex h-6 items-center gap-1 rounded-full px-2 text-xs font-semibold tabular",
                STATUS_STYLE[s].text,
                STATUS_STYLE[s].bg,
              )}
            >
              {t(`prep.check.status.${s}`)} {counts[s]}
            </span>
          ))}
          {v.state === "offline" && (
            <span className="inline-flex h-6 items-center gap-1 rounded-full bg-gold-400/15 px-2 text-xs font-semibold text-gold-400">
              <Globe className="size-3.5" aria-hidden />
              {t("prep.check.offlineTitle")}
            </span>
          )}
        </span>
        {v.checkedAt && <span className="text-white/45">{clockTime(v.checkedAt, timeZone, locale)}</span>}
      </>
    );
  }
  return (
    <div
      role="status"
      aria-label={t("prep.check.title", { n: v?.claims.length ?? 0 })}
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-white/[0.04] px-4 py-3 text-sm text-white/75"
    >
      {body}
      {action}
      {check.error && !check.phase && (
        <span className="basis-full text-xs text-rose-400">{failedText(t, check.error)}</span>
      )}
    </div>
  );
}

function failedText(t: ReturnType<typeof useI18n>["t"], error?: string) {
  const why = (["busy", "quota", "not_configured"] as const).find((k) => k === error) ?? "error";
  return t("prep.check.failed", { why: t(`prep.check.failedWhy.${why}`) });
}

function ClaimRow({ id, n, status, children }: { id: string; n: number; status: ClaimStatus; children: ReactNode }) {
  return (
    <li id={`check-${id}`} className="scroll-mt-28 rounded-2xl bg-white/[0.03] px-3.5 py-3 target:bg-sky-400/10">
      {/* The pills in a column of their own on wider screens, so every claim's text starts at the same place. */}
      <div className="flex flex-wrap items-start gap-x-2.5 gap-y-1.5 sm:flex-nowrap">
        <span className="shrink-0 sm:w-34">
          <StatusPill status={status} n={n} />
        </span>
        <div className="min-w-0 flex-1 basis-56 text-[15px] leading-6 text-white/85">{children}</div>
      </div>
    </li>
  );
}

/** A source link: the site's domain, and its date where it has one. */
function SourceLink({ url, label, detail }: { url: string; label?: string; detail?: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full bg-white/[0.05] px-2.5 py-1 text-xs text-sky-400 transition hover:bg-white/10"
    >
      <span className={cn("font-medium", detail ? "shrink-0" : "truncate")}>{label ?? hostOf(url)}</span>
      {detail && <span className="min-w-0 truncate text-white/45">· {detail}</span>}
      <span className="shrink-0 opacity-60" aria-hidden>
        ↗
      </span>
    </a>
  );
}

function Heading({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <h4 className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-white/70">
      {icon}
      {children}
    </h4>
  );
}

/**
 * The check in full: what was checked and when, each claim against the site's data, and Google Search's
 * grounded answer line by line with its sources and Google's Search Suggestions (kept together, unmodified,
 * as the Gemini API terms require), then the claims the web didn't check.
 */
export function FactCheckPanel({ verification: v, timeZone }: { verification: Verification; timeZone: string }) {
  const { t, locale } = useI18n();
  if (v.state === "failed") return null;
  const byData = v.claims.filter((c) => c.by === "data");
  const byWeb = v.claims.filter((c) => c.by === "web");
  const unchecked = v.claims.filter((c) => c.by === "none");
  const time = v.checkedAt ? clockTime(v.checkedAt, timeZone, locale) : "";
  const dataAt = v.data ? clockTime(v.data.at, timeZone, locale) : "";
  const how = v.web
    ? t("prep.check.how", { time, data: byData.length, web: byWeb.length, model: modelName(v.web.model) })
    : v.state === "offline"
      ? t("prep.check.howOffline", { time, data: byData.length })
      : t("prep.check.howData", { time });
  const number = new Map(v.claims.map((c) => [c.id, c]));

  return (
    <Card
      id="prep-check"
      role="region"
      aria-label={t("prep.check.title", { n: v.claims.length })}
      className="scroll-mt-24"
    >
      <div className="mb-3 flex items-center gap-2">
        <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold tracking-wide text-white/60 uppercase">
          <ShieldCheck className="size-4" />
          {t("prep.check.title", { n: v.claims.length })}
        </h3>
      </div>
      <p className="mb-4 text-sm text-white/60">{how}</p>

      {v.state === "offline" && (
        <div role="note" className="mb-4 flex gap-2.5 rounded-2xl bg-gold-400/10 px-4 py-3 text-sm text-gold-400">
          <Globe className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <span className="block font-semibold">{t("prep.check.offlineTitle")}</span>
            <span className="text-white/70">
              {t(`prep.check.offline.${offlineKey(v)}`, { max: WEB_CHECKS_PER_DAY })}{" "}
              {v.retryAt && t("prep.check.retryAt", { time: clockTime(v.retryAt, timeZone, locale) })}{" "}
              {t("prep.check.offlineTail")}
            </span>
          </span>
        </div>
      )}

      {v.claims.length === 0 && <p className="text-sm text-white/55">{t("prep.check.none")}</p>}

      {byData.length > 0 && (
        <section className="mb-5 last:mb-0">
          <Heading icon={<ShieldCheck className="size-4 text-white/45" />}>{t("prep.check.dataHeading")}</Heading>
          <ol className="grid grid-cols-1 gap-2">
            {byData.map((c) => (
              <ClaimRow key={c.id} id={c.id} n={c.n} status={c.status}>
                <p>{c.quote}</p>
                {c.original && (
                  <p className="mt-1 text-sm text-white/55">
                    {t("prep.check.corrected")} <s className="text-white/45">{c.original}</s>
                  </p>
                )}
                {c.basis && <p className="mt-1 text-sm text-white/50">{c.basis}</p>}
                {v.data && (
                  <p className="mt-2">
                    <SourceLink url={v.data.url} detail={t("prep.check.dataSource", { time: dataAt })} />
                  </p>
                )}
              </ClaimRow>
            ))}
          </ol>
        </section>
      )}

      {v.web && (
        <section className="mb-5 last:mb-0">
          <Heading icon={<Search className="size-4 text-white/45" />}>{t("prep.check.webHeading")}</Heading>
          <p className="mb-2.5 text-xs text-white/45">{t("prep.check.webNote", { model: modelName(v.web.model) })}</p>
          <ol className="grid grid-cols-1 gap-2">
            {v.web.lines.map((l) => (
              <ClaimRow key={l.id} id={l.id} n={number.get(l.id)?.n ?? 0} status={l.status}>
                <p>{l.text}</p>
                {l.sources.length > 0 && (
                  <p className="mt-2 flex flex-wrap gap-1.5">
                    {l.sources.map((s) => (
                      <SourceLink key={s.url} url={s.url} label={hostOf(s.url)} />
                    ))}
                  </p>
                )}
              </ClaimRow>
            ))}
          </ol>
          {v.web.suggestionsHtml ? (
            <div className="mt-3">
              <SearchSuggestions html={v.web.suggestionsHtml} label={t("prep.check.searches")} />
            </div>
          ) : (
            v.web.queries.length > 0 && (
              <p className="mt-3 flex flex-wrap gap-1.5">
                {v.web.queries.map((q) => (
                  <SourceLink key={q} url={`https://www.google.com/search?q=${encodeURIComponent(q)}`} label={q} />
                ))}
              </p>
            )
          )}
        </section>
      )}

      {unchecked.length > 0 && (
        <section>
          <Heading icon={<Globe className="size-4 text-white/45" />}>{t("prep.check.notSearched")}</Heading>
          <ol className="grid grid-cols-1 gap-2">
            {unchecked.map((c) => (
              <ClaimRow key={c.id} id={c.id} n={c.n} status={c.status}>
                <p>{c.quote}</p>
              </ClaimRow>
            ))}
          </ol>
        </section>
      )}
    </Card>
  );
}

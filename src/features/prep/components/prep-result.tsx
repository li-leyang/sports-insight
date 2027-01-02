"use client";

import { BookOpenText, Globe, Link2, Loader2, Mic, MessageCircleQuestion, Search, TriangleAlert } from "lucide-react";
import dynamic from "next/dynamic";
import { useMemo, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import type { PartialReason, Source } from "../events";
import type { Section as PrepSection } from "../verify/types";
import { modelName } from "../provider";
import { chineseCharacters, normalizeUrl, splitPrep } from "../sections";
import { CopyButton } from "./copy-button";
import { CheckBar, FactCheckPanel, SectionTally, type CheckView } from "./fact-check";
import { clockTime, hostOf } from "./format";

/**
 * The Markdown renderer (react-markdown and GFM, about 55 KB compressed) loads only with a prep to show: a
 * saved one is rendered on the server with the page, and a new one starts loading it when it is asked for
 * (see `loadPrepMarkdown`), long before the first words come back.
 */
const PrepMarkdown = dynamic(() => import("./prep-markdown").then((m) => m.PrepMarkdown));

/** Starts loading the Markdown renderer, so it is there when a new prep's first words arrive. */
export function loadPrepMarkdown() {
  void import("./prep-markdown");
}

type ResultPhase = "grounding" | "researching" | "writing" | "done" | "partial" | "failed";

export interface ResultView {
  content: string;
  sources: Source[];
  knownUrls: string[];
  searches: string[];
  phase: ResultPhase;
  /** Why it is partial or failed. */
  reason?: PartialReason | string;
  /** When the run started: the brief's information cutoff (ISO). */
  createdAt?: string;
  /** The model writing it, once known. */
  model?: string;
  /** False when it is written without web search. */
  webSearch?: boolean;
}

function Section({
  icon,
  title,
  action,
  children,
  className,
}: {
  icon: ReactNode;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card role="region" aria-label={title} className={className}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold tracking-wide text-white/60 uppercase">
          {icon}
          {title}
        </h3>
        {action}
      </div>
      {children}
    </Card>
  );
}

/** A version's title and how long it runs, in Chinese characters (200-240 a minute is the target). */
function VersionTitle({ title, body, className }: { title: string; body: string; className?: string }) {
  const { t } = useI18n();
  return (
    <p className={cn("mb-2 flex items-baseline gap-2 text-sm font-semibold text-court-300", className)}>
      {title}
      <span className="text-xs font-normal text-white/45 tabular">
        {t("prep.characters", { n: chineseCharacters(body) })}
      </span>
    </p>
  );
}

/** "2:30 版本" -> "2:30". */
const versionLabel = (title: string) => title.match(/\d:\d\d/)?.[0] ?? title;

/**
 * A prep as it is written or as saved: the brief, each monologue version and the questions, with sources, and
 * its fact check (`check`) once the writing is done: each section's claims marked in the text, and the check in
 * full below.
 */
export function PrepResult({ view, timeZone, check }: { view: ResultView; timeZone: string; check?: CheckView }) {
  const { t, locale } = useI18n();
  const sections = useMemo(() => splitPrep(view.content), [view.content]);
  const finished = view.phase === "done" || view.phase === "partial";
  const verification = finished ? check?.verification : undefined;
  const claims = verification && verification.state !== "failed" ? verification.claims : undefined;
  const of = (section: PrepSection) => claims?.filter((c) => c.section === section);
  const actions = (section: PrepSection, copy: ReactNode) =>
    claims ? (
      <div className="flex shrink-0 items-center gap-1.5">
        <SectionTally claims={claims} section={section} />
        {copy}
      </div>
    ) : (
      copy
    );
  const known = useMemo(
    () => (view.phase === "done" || view.phase === "partial" ? new Set(view.knownUrls.map(normalizeUrl)) : undefined),
    [view.knownUrls, view.phase],
  );
  const busy = view.phase === "grounding" || view.phase === "researching" || view.phase === "writing";
  const cutoff = view.createdAt && clockTime(view.createdAt, timeZone, locale);
  const nothingYet = !sections.brief && !sections.monologue && !sections.questions;

  return (
    <div className="grid grid-cols-1 gap-4" aria-busy={busy}>
      <div
        role="status"
        className={cn(
          "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-4 py-3 text-sm",
          view.phase === "failed" || view.phase === "partial"
            ? "bg-gold-400/10 text-gold-400"
            : view.phase === "done"
              ? "bg-mint-400/10 text-mint-400"
              : "bg-white/[0.06] text-white/75",
        )}
      >
        {busy && <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />}
        {(view.phase === "partial" || view.phase === "failed") && <TriangleAlert className="size-4 shrink-0" />}
        <span className="font-semibold">{t(`prep.phase.${view.phase}`)}</span>
        {(view.phase === "partial" || view.phase === "failed") && view.reason && (
          <span className="text-white/65">{t(`prep.reason.${reasonKey(view.reason)}`)}</span>
        )}
        {(cutoff || view.model) && (
          <span className="flex flex-wrap gap-x-3 text-white/50 sm:ml-auto">
            {view.model && <span>{t("prep.writtenBy", { model: modelName(view.model) })}</span>}
            {cutoff && <span>{t("prep.cutoff", { time: cutoff })}</span>}
          </span>
        )}
      </div>

      {check && finished && <CheckBar check={check} timeZone={timeZone} />}

      {view.webSearch === false && (
        <p role="note" className="flex gap-2.5 rounded-2xl bg-white/[0.04] px-4 py-3 text-sm text-white/65">
          <Globe className="mt-0.5 size-4 shrink-0 text-gold-400" aria-hidden />
          {t("prep.noWebSearch")}
        </p>
      )}

      {view.searches.length > 0 && (
        <details className="group rounded-2xl bg-white/[0.04] px-4 py-3 text-sm" open={busy}>
          <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-white/70 [&::-webkit-details-marker]:hidden">
            <Search className="size-4" aria-hidden />
            {t("prep.searches", { n: view.searches.length })}
          </summary>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {view.searches.map((q, i) => (
              <li key={`${i}-${q}`} className="rounded-full bg-white/[0.06] px-2.5 py-1 text-xs text-white/70">
                {q}
              </li>
            ))}
          </ul>
        </details>
      )}

      {nothingYet && busy && (
        <Card className="grid place-items-center gap-2 py-12 text-center text-white/55">
          <Loader2 className="size-6 animate-spin text-court-400" aria-hidden />
          <p>
            {t(
              view.phase === "grounding"
                ? "prep.waitGrounding"
                : view.webSearch === false
                  ? "prep.waitWriting"
                  : "prep.waitResearch",
            )}
          </p>
        </Card>
      )}

      {sections.brief !== undefined && (
        <Section
          icon={<BookOpenText className="size-4" />}
          title={t("prep.brief")}
          action={actions("brief", <CopyButton markdown={sections.brief} label={t("prep.brief")} />)}
        >
          <PrepMarkdown markdown={sections.brief} known={known} claims={of("brief")} />
        </Section>
      )}

      {sections.monologue && (
        <Section
          icon={<Mic className="size-4" />}
          title={t("prep.monologue")}
          action={actions(
            "monologue",
            sections.monologue.versions.length === 1 ? (
              <CopyButton markdown={sections.monologue.versions[0].body} label={t("prep.monologue")} />
            ) : undefined,
          )}
        >
          {sections.monologue.intro && (
            <PrepMarkdown markdown={sections.monologue.intro} className="mb-4" claims={of("monologue")} />
          )}
          <div className="grid grid-cols-1 gap-4">
            {sections.monologue.versions.map((v, i) =>
              sections.monologue!.versions.length === 1 ? (
                <div key={i}>
                  <VersionTitle title={v.title} body={v.body} />
                  <PrepMarkdown markdown={v.body} claims={of("monologue")} />
                </div>
              ) : (
                <div key={i} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 sm:p-5">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <VersionTitle title={v.title} body={v.body} className="mb-0" />
                    <CopyButton
                      markdown={v.body}
                      label={t("prep.monologueVersion", { length: versionLabel(v.title) })}
                    />
                  </div>
                  <PrepMarkdown markdown={v.body} claims={of("monologue")} />
                </div>
              ),
            )}
          </div>
        </Section>
      )}

      {sections.questions !== undefined && (
        <Section
          icon={<MessageCircleQuestion className="size-4" />}
          title={t("prep.questions")}
          action={actions("questions", <CopyButton markdown={sections.questions} label={t("prep.questions")} />)}
        >
          <PrepMarkdown markdown={sections.questions} known={known} claims={of("questions")} />
        </Section>
      )}

      {sections.extra && (
        <Card>
          <PrepMarkdown markdown={sections.extra} known={known} />
        </Card>
      )}

      {verification && <FactCheckPanel verification={verification} timeZone={timeZone} />}

      {view.sources.length > 0 && (
        <Section icon={<Link2 className="size-4" />} title={t("prep.sources", { n: view.sources.length })}>
          <ol className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            {view.sources.map((s) => (
              <li key={s.url} className="min-w-0">
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block min-w-0 rounded-xl bg-white/[0.04] px-3 py-2 transition hover:bg-white/[0.08]"
                >
                  <span className="block truncate font-medium text-white/85">{s.title || hostOf(s.url)}</span>
                  <span className="block truncate text-xs text-sky-400">{hostOf(s.url)}</span>
                </a>
              </li>
            ))}
          </ol>
        </Section>
      )}
    </div>
  );
}

const REASONS = [
  "time",
  "length",
  "api",
  "refused",
  "interrupted",
  "not_configured",
  "provider_quota",
  "provider_busy",
  "storage",
] as const;
function reasonKey(reason: string): (typeof REASONS)[number] {
  return (REASONS as readonly string[]).includes(reason) ? (reason as (typeof REASONS)[number]) : "api";
}

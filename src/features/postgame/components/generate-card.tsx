"use client";

import { CircleCheck, LoaderCircle, RefreshCw, Sparkles, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { nextPacificMidnight } from "@/lib/gemini/quota";
import type { PostgameQuota } from "../quota";
import type { PostgameError, RunView } from "../types";
import { resetLabel, timeOf } from "./labels";
import { UsageLines } from "./usage-lines";

/** What a press of Generate came to, beyond starting a run. */
export type GenerateNotice = { code: "current" } | { code: PostgameError; retryAt?: string };

const RUN_ERRORS = ["provider_quota", "quota_daily", "provider_busy", "not_configured"] as const;

/**
 * The page's main action: write questions for every ticked player on both teams and each team's own, in one go.
 * Says what a press will write, what she has left, and how the last run went; when nothing has changed since the
 * last questions, says so, with a quiet way to write them again anyway.
 */
export function GenerateCard({
  players,
  teams,
  writing,
  lastRun,
  notice,
  quota,
  disabled,
  quiet,
  now,
  onGenerate,
}: {
  /** Ticked players, on both teams. */
  players: number;
  /** The teams whose own questions a press writes, by name. */
  teams: string[];
  writing: boolean;
  lastRun?: RunView;
  notice?: GenerateNotice;
  quota?: PostgameQuota;
  disabled?: boolean;
  /** Another step is the page's main action now (sending PR the players): the button steps back. */
  quiet?: boolean;
  /** About now (the page's clock), for when the free quota comes back. */
  now: number;
  onGenerate: (force: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const dailyText = (retryAt?: string) =>
    t("postgame.errors.quota_daily", {
      time: resetLabel(retryAt ?? nextPacificMidnight(now).toISOString(), locale),
    });
  const failed =
    !writing && lastRun?.status === "failed" ? (RUN_ERRORS.find((c) => c === lastRun.error) ?? "api") : undefined;
  return (
    <section
      aria-labelledby="postgame-generate"
      className="grid grid-cols-1 gap-3 rounded-[var(--radius-card)] bg-gradient-to-br from-court-500/15 via-ink-800/40 to-transparent p-4 ring-1 ring-court-400/25 sm:p-5"
    >
      <div className="grid gap-1">
        <h2 id="postgame-generate" className="scroll-mt-48 text-lg font-bold">
          {t("postgame.generate.title")}
        </h2>
        <p className="text-sm text-white/65">
          {players
            ? t("postgame.generate.what", { players, teams: teams.join(t("postgame.generate.and")) })
            : t("postgame.generate.whatNoPlayers", { teams: teams.join(t("postgame.generate.and")) })}
        </p>
      </div>
      <Button
        type="button"
        size="lg"
        variant={quiet ? "secondary" : undefined}
        disabled={writing || disabled}
        onClick={() => onGenerate(false)}
        className="w-full sm:w-fit"
      >
        {writing ? <LoaderCircle className="size-5 animate-spin" /> : <Sparkles className="size-5" />}
        {writing ? t("postgame.generate.writing") : t("postgame.generate.go")}
      </Button>
      <UsageLines kind="questions" quota={quota} />
      <p className="text-sm text-white/50">{t("postgame.generate.auto")}</p>

      {notice?.code === "current" ? (
        <div role="status" className="grid gap-1 rounded-2xl bg-mint-400/10 px-4 py-3 text-sm text-mint-400">
          <p className="flex items-start gap-2">
            <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t("postgame.generate.current")}
          </p>
          <button
            type="button"
            onClick={() => onGenerate(true)}
            disabled={writing || disabled}
            className="-mx-3 -mb-2 flex h-11 w-fit items-center gap-1.5 rounded-full px-3 text-sm font-medium text-white/70 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <RefreshCw className="size-4" aria-hidden />
            {t("postgame.generate.anyway")}
          </button>
        </div>
      ) : notice ? (
        <p role="alert" className="flex items-start gap-2 rounded-2xl bg-amber-300/10 px-4 py-3 text-sm text-amber-300">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {notice.code === "quota_daily"
            ? dailyText(notice.retryAt)
            : t(`postgame.errors.${notice.code}`, { time: timeOf(notice.retryAt, locale) })}
        </p>
      ) : (
        failed && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-2xl bg-amber-300/10 px-4 py-3 text-sm text-amber-300"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {failed === "quota_daily" ? dailyText() : t(`postgame.runError.${failed}`)}
          </p>
        )
      )}
    </section>
  );
}

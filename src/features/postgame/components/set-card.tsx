"use client";

import { History } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { modelName } from "@/lib/ai/model-name";
import { isCurrent } from "../status";
import type { LiveView, QuestionSetView } from "../types";
import { momentLabel, scoreLabel } from "./labels";
import { QuestionSet } from "./question-set";

/**
 * A player's (or a team's) questions: the newest set, headed by the moment and score it was written at and
 * whether the score has moved since, with the one before a tap away (only the 2 newest are kept).
 */
export function SetCard({
  sets,
  live,
  picked,
  onToggle,
  empty,
}: {
  /** Newest first. */
  sets: QuestionSetView[];
  live?: LiveView;
  picked: Set<string>;
  onToggle: (key: string) => void;
  /** What to say when there is no set yet. */
  empty: ReactNode;
}) {
  const { t, locale } = useI18n();
  const [older, setOlder] = useState(false);
  const set = (older && sets[1]) || sets[0];
  if (!set) {
    return <p className="rounded-2xl bg-white/[0.03] px-4 py-3 text-sm leading-relaxed text-white/55">{empty}</p>;
  }
  const current = set === sets[0] && isCurrent(set.snapshot, live);
  return (
    <div className="grid grid-cols-1 gap-2">
      <div className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm font-semibold text-white">{momentLabel(set.snapshot, locale)}</span>
        <span className="text-sm text-white/60 tabular">{scoreLabel(set.snapshot)}</span>
        <span
          className={cn(
            "inline-flex h-6 items-center rounded-full px-2 text-xs font-semibold",
            set !== sets[0]
              ? "bg-white/[0.08] text-white/60"
              : current
                ? "bg-mint-400/15 text-mint-400"
                : "bg-amber-300/15 text-amber-300",
          )}
        >
          {set !== sets[0]
            ? t("postgame.sets.previous")
            : current
              ? t("postgame.sets.latest")
              : t("postgame.sets.stale")}
        </span>
        {set.model && <span className="text-xs text-white/35 max-sm:hidden">{modelName(set.model)}</span>}
        {sets.length > 1 && (
          <button
            type="button"
            aria-pressed={older}
            onClick={() => setOlder((v) => !v)}
            className="ml-auto flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-court-300 transition hover:bg-white/[0.06]"
          >
            <History className="size-4" aria-hidden />
            {older ? t("postgame.sets.showLatest") : t("postgame.sets.showPrevious")}
          </button>
        )}
      </div>
      <QuestionSet set={set} picked={picked} onToggle={onToggle} />
    </div>
  );
}

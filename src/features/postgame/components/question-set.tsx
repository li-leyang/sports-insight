"use client";

import { Check, TriangleAlert } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { modelName } from "@/lib/ai/model-name";
import type { QuestionSetView } from "../types";
import { checkpointLabel } from "./labels";

/** The key of one question, for picking it: the set and its place in the set. */
const questionKey = (set: QuestionSetView, i: number) => `${set.id}:${i}`;

/**
 * One question set: each question with its angle under it and a big checkbox to pick it for air (she picks 3-4
 * of the 5-6). Questions with a number the data didn't have are marked to check.
 */
export function QuestionSet({
  set,
  picked,
  onToggle,
  title,
  className,
}: {
  set: QuestionSetView;
  picked: Set<string>;
  onToggle: (key: string) => void;
  title?: string;
  className?: string;
}) {
  const { t, locale } = useI18n();
  const snapshot = set.snapshot;
  const score =
    snapshot?.home &&
    `${snapshot.away.abbreviation} ${snapshot.away.score}-${snapshot.home.score} ${snapshot.home.abbreviation}`;
  return (
    <section
      aria-label={title ?? checkpointLabel(set.checkpoint, t, locale)}
      className={cn("grid grid-cols-1 gap-2", className)}
    >
      <header className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-white/45">
        {title && <h4 className="text-sm font-semibold text-white/80">{title}</h4>}
        <span className="font-medium text-court-300">{checkpointLabel(set.checkpoint, t, locale)}</span>
        {score && <span className="tabular">{score}</span>}
        {set.model && <span className="max-sm:hidden">· {modelName(set.model)}</span>}
      </header>
      <ol className="grid grid-cols-1 gap-1.5">
        {set.questions.map((q, i) => {
          const key = questionKey(set, i);
          const on = picked.has(key);
          return (
            <li key={key}>
              <label
                className={cn(
                  "flex min-h-14 cursor-pointer gap-3 rounded-2xl px-3 py-3 transition select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-court-400",
                  on ? "bg-court-500/15 ring-1 ring-court-400/50" : "bg-white/[0.04] hover:bg-white/[0.07]",
                )}
              >
                <input type="checkbox" checked={on} onChange={() => onToggle(key)} className="sr-only" />
                <span
                  aria-hidden
                  className={cn(
                    "mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg border transition",
                    on ? "border-court-400 bg-court-400 text-ink-950" : "border-white/25",
                  )}
                >
                  {on && <Check className="size-4" strokeWidth={3} />}
                </span>
                <span className="grid min-w-0 gap-1">
                  <span className="text-[15px] leading-snug text-white" lang="en">
                    {q.question}
                  </span>
                  <span className="text-xs leading-snug text-white/50" lang="en">
                    {q.intent}
                  </span>
                  {q.check && (
                    <span className="flex items-center gap-1 text-xs text-amber-300/90">
                      <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
                      {t("postgame.sets.checkNumbers", { numbers: q.check.join(", ") })}
                    </span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

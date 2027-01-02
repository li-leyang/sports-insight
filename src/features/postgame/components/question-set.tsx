"use client";

import { Check, TriangleAlert } from "lucide-react";
import { useOffline } from "@/features/pwa/offline-status";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import type { QuestionSetView } from "../types";

/** The key of one question, for picking it: the set and its place in the set. */
const questionKey = (set: QuestionSetView, i: number) => `${set.id}:${i}`;

/**
 * One set's questions: each in English as she will ask it, with its angle in Chinese under it, and a big checkbox
 * to pick it for air (she picks 3-4 of the 5-6). Questions with a number the data didn't have are marked to
 * check.
 */
export function QuestionSet({
  set,
  picked,
  onToggle,
}: {
  set: QuestionSetView;
  picked: Set<string>;
  onToggle: (key: string) => void;
}) {
  const { t } = useI18n();
  // Picking saves at once: offline, the picks stay as saved.
  const { offline } = useOffline();
  return (
    <ol className="grid grid-cols-1 gap-1.5">
      {set.questions.map((q, i) => {
        const key = questionKey(set, i);
        const on = picked.has(key);
        return (
          <li key={key}>
            <label
              className={cn(
                "flex min-h-14 gap-3 rounded-2xl px-3 py-3 transition select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-court-400",
                on ? "bg-court-500/15 ring-1 ring-court-400/50" : "bg-white/[0.04]",
                offline ? "cursor-default" : cn("cursor-pointer", !on && "hover:bg-white/[0.07]"),
              )}
            >
              <input
                type="checkbox"
                checked={on}
                disabled={offline}
                onChange={() => onToggle(key)}
                className="sr-only"
              />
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
                <span className="text-base leading-snug text-white" lang="en">
                  {q.question}
                </span>
                <span className="text-sm leading-snug text-white/55" lang="zh-CN">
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
  );
}

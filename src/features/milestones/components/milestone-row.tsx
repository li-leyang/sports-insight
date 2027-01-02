"use client";

import { ChevronDown, TriangleAlert } from "lucide-react";
import Image from "next/image";
import { useId, useState } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import type { Described } from "../describe";

export type ChipTone = "strong" | "good" | "plain" | "muted";

const TONE: Record<ChipTone, string> = {
  strong: "bg-gold-400/15 text-gold-400",
  good: "bg-mint-400/15 text-mint-400",
  plain: "bg-sky-400/12 text-sky-300",
  muted: "bg-white/[0.07] text-white/60",
};

function Chip({ chip, tone, className }: { chip: string; tone: ChipTone; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap",
        TONE[tone],
        className,
      )}
    >
      {chip}
    </span>
  );
}

/**
 * One milestone, record or alert: the player's headshot, the line in large type with its chip ("Likely", "New
 * high"), one short key line (his total and form, or what tonight needs) and any warning in amber, always shown.
 * What it is measured from in full (how the total is made up, the list and its date, when ESPN was read) opens
 * under "Basis", row by row. Used by Prep's card and the live alerts alike.
 */
export function MilestoneRow({
  described,
  headshot,
  chip,
  tone,
}: {
  described: Described;
  headshot?: string;
  chip: string;
  tone: ChipTone;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const basisId = useId();
  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span className="relative mt-0.5 size-9 shrink-0 overflow-hidden rounded-full bg-white/8">
        {headshot && <Image src={headshot} alt="" fill sizes="36px" className="object-cover object-top" />}
      </span>
      <div className="grid min-w-0 flex-1 gap-1">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-[15px] leading-snug font-medium text-white/90">{described.text}</p>
          <Chip chip={chip} tone={tone} className="mt-px max-sm:hidden" />
        </div>
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 text-xs leading-relaxed text-white/55">
            {/* On a phone the chip leads the key line, so the headline keeps the width. */}
            <Chip chip={chip} tone={tone} className="mr-1.5 align-[1px] sm:hidden" />
            {/* Each part whole, where it fits; a dot ends the part before the next, never leads a line. */}
            {described.key.map((part, i) => (
              <span key={part}>
                {i > 0 && " "}
                <span className="inline-block">
                  {part}
                  {i < described.key.length - 1 && " ·"}
                </span>
              </span>
            ))}
          </p>
          {/* A thumb's size (44px), drawn no taller than the line it sits on. */}
          <button
            type="button"
            aria-expanded={open}
            aria-controls={basisId}
            onClick={() => setOpen((o) => !o)}
            className="-my-3 -mr-2 inline-flex h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-white/55 transition hover:text-white focus-visible:ring-2 focus-visible:ring-court-400 focus-visible:outline-none"
          >
            {open ? t("milestones.basisToggle.hide") : t("milestones.basisToggle.show")}
            <ChevronDown aria-hidden className={cn("size-3.5 transition-transform", open && "rotate-180")} />
          </button>
        </div>
        {described.warnings.map((w) => (
          <p key={w} className="flex items-start gap-1.5 text-xs leading-relaxed text-amber-300">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span>{w}</span>
          </p>
        ))}
        <div
          id={basisId}
          hidden={!open}
          className="mt-0.5 grid gap-0.5 border-l border-white/10 pl-2.5 text-xs leading-relaxed text-white/45"
        >
          {described.basis.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </div>
    </li>
  );
}

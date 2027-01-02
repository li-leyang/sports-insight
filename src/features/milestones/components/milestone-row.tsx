import { TriangleAlert } from "lucide-react";
import Image from "next/image";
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
 * high"), then what it is measured from in small type, and any warning in amber. Rendered on the server (Prep,
 * Today) and in the browser (the live alerts) alike.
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
        <p className="text-xs leading-relaxed text-white/45">
          {/* On a phone the chip leads the small print, so the line keeps the width. */}
          <Chip chip={chip} tone={tone} className="mr-1.5 align-[1px] sm:hidden" />
          {described.basis.join(" · ")}
        </p>
        {described.warnings.map((w) => (
          <p key={w} className="flex items-start gap-1.5 text-xs leading-relaxed text-amber-300">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span>{w}</span>
          </p>
        ))}
      </div>
    </li>
  );
}

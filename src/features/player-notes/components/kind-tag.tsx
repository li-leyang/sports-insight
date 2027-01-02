import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import type { NoteKind } from "../model";

/** Each kind's color, the same everywhere notes are shown. */
export const KIND_STYLES: Record<NoteKind, string> = {
  likes: "bg-mint-400/15 text-mint-400",
  avoid: "bg-rose-400/15 text-rose-400",
  background: "bg-sky-400/15 text-sky-400",
  gossip: "bg-violet-400/15 text-violet-400",
  interview_tips: "bg-gold-400/15 text-gold-400",
};

export function KindTag({ kind, t, className }: { kind: NoteKind; t: Translate; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        KIND_STYLES[kind],
        className,
      )}
    >
      {t(`playerNotes.kinds.${kind}`)}
    </span>
  );
}

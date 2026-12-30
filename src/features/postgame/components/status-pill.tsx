import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import type { InterviewStatus } from "../status";

const STYLE: Record<InterviewStatus, string> = {
  upcoming: "bg-white/[0.08] text-white/65",
  live: "bg-rose-400/15 text-rose-400",
  done: "bg-mint-400/15 text-mint-400",
};

/** Where an interview stands, in a pill: 未开始 / 进行中 / 已完成. */
export function StatusPill({ status, t, className }: { status: InterviewStatus; t: Translate; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-7 shrink-0 items-center rounded-full px-3 text-sm font-semibold whitespace-nowrap",
        STYLE[status],
        className,
      )}
    >
      {t(`postgame.status.${status}`)}
    </span>
  );
}

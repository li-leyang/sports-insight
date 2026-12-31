import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[var(--radius-card)] glass p-5 sm:p-6", className)} {...props} />;
}

/**
 * A card's title, with when its data was read (`stamp`, a FreshnessStamp) and a link or control (`action`).
 * All three share one line where they fit, the stamp beside the action. Where they don't (a narrow card, a
 * phone, a long title), the stamp moves under the title while the action stays on the title's line, so the
 * link never drops below the stamp. Content decides, not the screen: a short title on a phone keeps one line.
 */
export function CardHeader({
  title,
  icon,
  stamp,
  action,
  className,
}: {
  title: ReactNode;
  icon?: ReactNode;
  stamp?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const heading = (
    <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold tracking-wide text-white/60 uppercase">
      {icon}
      {title}
    </h2>
  );
  if (!stamp)
    return (
      <div className={cn("mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5", className)}>
        {heading}
        {action}
      </div>
    );
  return (
    <div className={cn("mb-4 flex items-start justify-between gap-x-3", className)}>
      {/* Title and stamp wrap within their own box: a stamp alone on its line starts under the title. The box
          takes the room the action leaves and asks for none (inline-size containment): a long stamp truncates
          instead of widening the card, and with it the page, past a phone's screen. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1 [contain:inline-size]">
        {heading}
        {stamp}
      </div>
      {action && <div className="flex min-h-5 shrink-0 items-center">{action}</div>}
    </div>
  );
}

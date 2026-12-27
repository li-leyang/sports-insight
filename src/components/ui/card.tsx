import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[var(--radius-card)] glass p-5 sm:p-6", className)} {...props} />;
}

export function CardHeader({
  title,
  icon,
  action,
  className,
}: {
  title: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5", className)}>
      <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold tracking-wide text-white/60 uppercase">
        {icon}
        {title}
      </h2>
      {action}
    </div>
  );
}

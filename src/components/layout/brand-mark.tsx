import { cn } from "@/lib/cn";

/** The basketball app icon. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-court-500 to-sun text-night shadow-[0_8px_24px_-8px_rgb(255_107_44/0.9)] [&>svg]:size-6",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3v18M5.6 5.6c3.5 3.5 3.5 9.3 0 12.8M18.4 5.6c-3.5 3.5-3.5 9.3 0 12.8" />
      </svg>
    </span>
  );
}

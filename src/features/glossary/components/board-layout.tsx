import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";

/**
 * The board's layout, shared by the board and its placeholder so nothing moves when the board's code arrives:
 * the court on the left on wide screens (and on top on phones), the controls and the steps beside it. The court
 * box keeps the court's own aspect ratio (court.ts, BOARD: 51.5 by 48.5 feet).
 */
export const boardGrid = "grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-6";
export const courtBox = "aspect-[103/97] w-full";

export function BoardPlaceholder({ label }: { label: string }) {
  return (
    <div className={boardGrid} role="status" aria-label={label}>
      <Skeleton className={cn(courtBox, "rounded-2xl")} />
      <div className="grid content-start gap-3">
        <Skeleton className="h-11" />
        <Skeleton className="h-40" />
      </div>
    </div>
  );
}

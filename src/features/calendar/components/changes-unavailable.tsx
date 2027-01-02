import { TriangleAlert } from "lucide-react";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";

/**
 * Says her changes to the travel days (moved days, cities after a stay, kept clashes) couldn't be read, so what
 * is shown is what her games call for (`changesFailed`, src/lib/supabase/optional.ts).
 */
export function ChangesUnavailable({ t, className }: { t: Translate; className?: string }) {
  return (
    <p
      role="status"
      className={cn("flex items-start gap-2 rounded-2xl bg-amber-300/10 px-4 py-3 text-sm text-amber-300", className)}
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      {t("calendar.changesUnavailable")}
    </p>
  );
}

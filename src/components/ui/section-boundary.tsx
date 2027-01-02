"use client";

import { CloudOff } from "lucide-react";
import { catchError, type ErrorInfo } from "next/error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";

/**
 * One part of a page that fails on its own: what it throws (a read from ESPN that timed out, say) becomes a
 * small card with a way to try again, and the rest of the page stays, instead of the whole page giving way to the
 * segment's error page. `quiet` parts (a chip beside something else) just leave their place empty. The error is
 * still logged on the server where it was thrown.
 */
function SectionFallback({ quiet = false, className }: { quiet?: boolean; className?: string }, { retry }: ErrorInfo) {
  const { t } = useI18n();
  if (quiet) return null;
  return (
    <Card role="status" className={cn("flex items-center gap-3 text-sm text-white/60", className)}>
      <CloudOff className="size-5 shrink-0 text-court-400" aria-hidden />
      <span className="min-w-0 flex-1">{t("common.sectionFailed")}</span>
      <Button variant="secondary" size="sm" onClick={() => retry()}>
        {t("common.tryAgain")}
      </Button>
    </Card>
  );
}

export const SectionBoundary = catchError(SectionFallback);

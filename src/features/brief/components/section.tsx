import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { FoldBody, FoldButton, FoldProvider, FoldSummary } from "@/components/ui/fold";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { cn } from "@/lib/cn";
import type { Cadence } from "@/lib/freshness";
import type { FreshnessStampProps } from "@/components/ui/freshness-stamp";
import type { RunStamp } from "../api";

/**
 * A section of the brief: a card titled like the others on the site, with when its data was last read and a
 * link to the fuller page. `id` lets the page link to it. With `fold` (Today), it folds to its header and a line.
 */
export function BriefSection({
  id,
  title,
  icon,
  updatedAt,
  cadence = "minutes",
  verb,
  latest,
  more,
  fold,
  children,
  className,
}: {
  id?: string;
  title: string;
  icon: ReactNode;
  /** When the section's sources were last read, for the "Updated" stamp (amber after a failed run). */
  updatedAt?: RunStamp;
  /** How often its job runs (the news every 15 minutes, episodes hourly): older than that allows, it shows late. */
  cadence?: Cadence;
  /** "Checked" when the job reads its sources and may find nothing new, with when the newest found is from. */
  verb?: FreshnessStampProps["verb"];
  latest?: FreshnessStampProps["latest"];
  more?: { href: string; label: string; external?: boolean };
  /** Folds to its header and `summary`, as she left it (`folded`, from src/lib/folded.ts), remembered by `id`. */
  fold?: CardFold;
  children: ReactNode;
  className?: string;
}) {
  const link = more && (
    <Link
      href={more.href}
      {...(more.external && { target: "_blank", rel: "noopener noreferrer" })}
      className="flex shrink-0 items-center gap-0.5 text-sm font-medium text-court-300 hover:text-court-400"
    >
      {more.label}
      <ChevronRight className="size-4" aria-hidden />
    </Link>
  );
  // Folded, the card is its title, link and button, and a line under them: the stamp, which may need a line of its
  // own (#96's CardHeader), folds away with the body, so a folded card is one height.
  const stamp = updatedAt && (
    <FoldBody secondary>
      <FreshnessStamp at={updatedAt.at} cadence={cadence} failed={updatedAt.failed} verb={verb} latest={latest} />
    </FoldBody>
  );
  const card = (
    <Card id={id} role="region" aria-label={title} className={cn("scroll-mt-4 lg:scroll-mt-6", className)}>
      <CardHeader
        title={title}
        icon={icon}
        stamp={stamp}
        action={
          (link || fold) && (
            // No gap: the chevron's 44px target already keeps its icon clear of the link, and every pixel the
            // action takes is one the stamp loses on a phone.
            <div className="flex items-center">
              {link}
              <FoldButton />
            </div>
          )
        }
      />
      {fold && <FoldSummary>{fold.summary}</FoldSummary>}
      <FoldBody>{children}</FoldBody>
    </Card>
  );
  return fold ? (
    <FoldProvider id={fold.id} folded={fold.folded} title={title}>
      {card}
    </FoldProvider>
  ) : (
    card
  );
}

/** A Today card's folding: its id in the cookie, whether she left it folded, and the line it shows folded. */
export interface CardFold {
  id: string;
  folded: boolean;
  summary?: ReactNode;
}

/**
 * A Today card's folding, when it folds (`folded` set): the line it shows folded is `parts`, joined, or "nothing
 * new" without any.
 */
export function foldOf(id: string, folded: boolean | undefined, parts: string[]): CardFold | undefined {
  return folded === undefined ? undefined : { id, folded, summary: parts.filter(Boolean).join(" · ") || undefined };
}

/** A small rounded label, like the site's other tags. */
export function Tag({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-semibold text-white/60",
        className,
      )}
    >
      {children}
    </span>
  );
}

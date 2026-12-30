import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { cn } from "@/lib/cn";
import type { Cadence } from "@/lib/freshness";
import type { FreshnessStampProps } from "@/components/ui/freshness-stamp";
import type { RunStamp } from "../api";

/**
 * A section of the brief: a card titled like the others on the site, with when its data was last read and a
 * link to the fuller page. `id` lets the page link to it.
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
  const stamp = (place: string) =>
    updatedAt && (
      <FreshnessStamp
        at={updatedAt.at}
        cadence={cadence}
        failed={updatedAt.failed}
        verb={verb}
        latest={latest}
        className={place}
      />
    );
  return (
    <Card id={id} role="region" aria-label={title} className={cn("scroll-mt-4 lg:scroll-mt-6", className)}>
      <CardHeader
        title={title}
        icon={icon}
        action={
          (updatedAt || link) && (
            <div className="flex items-center gap-3">
              {stamp("max-sm:hidden")}
              {link}
            </div>
          )
        }
      />
      {/* On phones the header has no room for it: under the title, so how fresh the section is shows first. */}
      {stamp("-mt-2 mb-4 flex sm:hidden")}
      {children}
    </Card>
  );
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

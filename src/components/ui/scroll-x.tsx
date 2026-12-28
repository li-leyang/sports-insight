"use client";

import { type ReactNode, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * A sideways-scrolling box that says whether it is scrolled (`data-scrolled`), so pinned columns can take a
 * background and edge only while something passes under them. Style them with `group-data-scrolled/scroll:`.
 */
export function ScrollX({ children, className }: { children: ReactNode; className?: string }) {
  const [scrolled, setScrolled] = useState(false);
  return (
    <div
      data-scrolled={scrolled || undefined}
      onScroll={(e) => setScrolled(e.currentTarget.scrollLeft > 0)}
      className={cn("group/scroll scrollbar-none overflow-x-auto", className)}
    >
      {children}
    </div>
  );
}

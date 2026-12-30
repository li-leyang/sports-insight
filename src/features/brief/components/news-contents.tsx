"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

export interface ContentsEntry {
  /** The section's element id. */
  id: string;
  label: string;
  /** How many it lists, when known. */
  count?: number;
}

/**
 * Where a section counts as reached: below the phone's sticky bars (the top bar and this row), and on desktop near
 * the top. A section whose top is above this line is the one being read.
 */
const READ_LINE = 150;

/**
 * News's contents: a chip per section, with how many it lists, that jumps to it. On phones and tablets a row
 * that scrolls sideways and stays under the top bar while the page scrolls, the section being read marked; on
 * desktop the same row, in place (no top bar to clear, and the sections are near). The sections keep clear of the
 * bars with their scroll margin (`SECTION_SCROLL_MARGIN` on the page).
 */
export function NewsContents({ entries, label }: { entries: ContentsEntry[]; label: string }) {
  const [current, setCurrent] = useState<string>();
  const [stuck, setStuck] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const row = useRef<HTMLOListElement>(null);
  const ids = entries.map((e) => e.id).join(" ");

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      // Stuck under the top bar, it takes the bar's background; in place, the page's.
      const bar = nav.current;
      if (bar) {
        const style = getComputedStyle(bar);
        setStuck(style.position === "sticky" && bar.getBoundingClientRect().top <= parseFloat(style.top) + 0.5);
      }
      const sections = ids.split(" ").flatMap((id) => document.getElementById(id) ?? []);
      if (!sections.length) return;
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const reached = sections.filter((el) => el.getBoundingClientRect().top <= READ_LINE);
      setCurrent(atEnd ? sections.at(-1)!.id : reached.at(-1)?.id);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ids]);

  // The chip being read stays in view in the row.
  useEffect(() => {
    const box = row.current;
    const chip = current && box?.querySelector<HTMLElement>(`[data-section="${current}"]`);
    if (!box || !chip) return;
    const left = chip.offsetLeft - box.offsetLeft;
    if (left < box.scrollLeft || left + chip.offsetWidth > box.scrollLeft + box.clientWidth)
      box.scrollTo({ left: Math.max(0, left - 16), behavior: "smooth" });
  }, [current]);

  return (
    <nav
      ref={nav}
      aria-label={label}
      data-stuck={stuck || undefined}
      className={cn(
        // Phones and tablets: under the top bar (its padding, the 40-pixel buttons, its padding), full width,
        // and once stuck there opaque like it.
        "sticky top-[calc(max(0.75rem,env(safe-area-inset-top))+3.25rem)] z-20 -mx-4 -my-2 px-4 py-2 transition-colors data-stuck:bg-ink-950 sm:-mx-6 sm:px-6",
        "lg:static lg:mx-0 lg:my-0 lg:p-0",
      )}
    >
      <ol ref={row} className="scrollbar-none flex scroll-fade-x gap-2 overflow-x-auto">
        {entries.map((e) => (
          <li key={e.id} className="shrink-0">
            <a
              href={`#${e.id}`}
              data-section={e.id}
              aria-current={current === e.id ? "location" : undefined}
              className={cn(
                "flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition-colors",
                current === e.id
                  ? "bg-white text-ink-950"
                  : "bg-white/[0.06] text-white/70 hover:bg-white/10 hover:text-white",
              )}
            >
              {e.label}
              {e.count !== undefined && (
                <span
                  className={cn("text-xs font-medium tabular", current === e.id ? "text-ink-950/55" : "text-white/40")}
                >
                  {e.count}
                </span>
              )}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

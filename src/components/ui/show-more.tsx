"use client";

import { ChevronDown } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * A list's first rows, the rest behind "Show all (N)" / "展开全部 (N)", and "Show less" / "收起" to fold them
 * again. Both parts are rendered on the server, so nothing loads on open. Folding from far down keeps the button
 * in view instead of leaving her in the next section.
 */
export function ShowMore({
  children,
  rest,
  more,
  less,
  gap = "gap-4",
  className,
}: {
  /** Always shown. */
  children: ReactNode;
  /** Shown when open; nothing to open without it. */
  rest?: ReactNode;
  /** The labels, translated: "展开全部 (24)", "收起". */
  more: string;
  less: string;
  /** Between the rows, the rest and the button: as the list's own gap, so the rest continues it. */
  gap?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  return (
    <div className={cn("grid", gap, className)}>
      {children}
      {rest && (
        <>
          <div id={id} hidden={!open} className={cn("grid", gap)}>
            {rest}
          </div>
          <button
            ref={button}
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => {
              setOpen(!open);
              // After folding, the button is where the first rows end: bring it back into view if it went above.
              if (open)
                requestAnimationFrame(() => {
                  const el = button.current;
                  if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "center" });
                });
            }}
            className="flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-white/[0.06] text-sm font-semibold text-white/70 select-none hover:bg-white/10 hover:text-white"
          >
            {open ? less : more}
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
          </button>
        </>
      )}
    </div>
  );
}

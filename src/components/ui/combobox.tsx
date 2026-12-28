"use client";

import { Search, X } from "lucide-react";
import Image from "next/image";
import { useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";

export interface ComboboxOption {
  value: string;
  label: string;
  /** More text to match on, not shown: an English name behind a Chinese one. */
  keywords?: string;
  image?: string;
}

/** Lower case, accents dropped: "Dončić" matches "doncic". */
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Whether an option matches what was typed: every word of it, anywhere in the label or keywords. */
export function matches(option: ComboboxOption, query: string): boolean {
  const haystack = fold(`${option.label} ${option.keywords ?? ""}`);
  return fold(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

/**
 * A text box that suggests options as you type, for picking one of many (a player out of dozens). Arrow keys
 * move through the suggestions, Enter picks, Escape closes; the clear button goes back to none. Follows the
 * ARIA combobox pattern, so screen readers announce the list and the active option.
 */
export function Combobox({
  options,
  value,
  onChange,
  placeholder,
  label,
  noMatches,
  className,
}: {
  options: ComboboxOption[];
  /** "" for none. */
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  noMatches: string;
  className?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const chosen = options.find((o) => o.value === value);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const found = query ? options.filter((o) => matches(o, query)) : options;

  const pick = (option?: ComboboxOption) => {
    onChange(option?.value ?? "");
    setQuery("");
    setOpen(false);
  };

  return (
    <div className={cn("relative", className)}>
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-white/40"
      />
      <input
        ref={input}
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && found[active] ? `${id}-${active}` : undefined}
        // While closed it shows the choice; typing starts a search.
        value={open ? query : (chosen?.label ?? "")}
        placeholder={chosen ? chosen.label : placeholder}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((i) => Math.min(i + 1, found.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && open) {
            e.preventDefault();
            if (found[active]) pick(found[active]);
          } else if (e.key === "Escape") {
            setQuery("");
            setOpen(false);
          }
        }}
        className="h-10 w-full rounded-2xl border border-white/10 bg-white/5 pr-10 pl-10 text-sm text-white transition outline-none placeholder:text-white/40 focus:border-court-400/70 focus:bg-white/8"
      />
      {(chosen || query) && (
        <button
          type="button"
          aria-label={placeholder}
          // Before the input loses focus, so the list doesn't close first.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            pick(undefined);
            input.current?.blur();
          }}
          className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"
        >
          <X className="size-4" />
        </button>
      )}
      {open && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-white/10 bg-ink-900 p-1 shadow-2xl"
        >
          {found.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-white/45">{noMatches}</li>
          ) : (
            found.map((o, i) => (
              <li
                key={o.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={o.value === value}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(o)}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-sm",
                  i === active && "bg-white/10",
                  o.value === value && "font-semibold text-court-300",
                )}
              >
                {o.image !== undefined && (
                  <span className="relative size-7 shrink-0 overflow-hidden rounded-full bg-white/8">
                    {o.image && <Image src={o.image} alt="" fill sizes="28px" className="object-cover object-top" />}
                  </span>
                )}
                <span className="truncate">{o.label}</span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

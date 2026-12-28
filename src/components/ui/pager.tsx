import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { pageLinks } from "@/features/stats/table";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";

/**
 * Page numbers with previous and next: links when each page has its own address (`href`), buttons when the
 * page turns in the browser (`onPage`).
 */
export function Pager({
  page,
  pages,
  href,
  onPage,
  t,
}: {
  page: number;
  pages: number;
  href?: (page: number) => string;
  onPage?: (page: number) => void;
  t: Translate;
}) {
  const style = (on: boolean, disabled = false) =>
    cn(
      "grid h-8 min-w-8 place-items-center rounded-full px-2 text-sm font-medium tabular-nums transition",
      on ? "bg-white text-ink-950" : "text-white/65 hover:bg-white/10 hover:text-white",
      disabled && "pointer-events-none opacity-30",
    );
  const to = (n: number, label: string, children: ReactNode, opts: { on?: boolean; disabled?: boolean } = {}) =>
    href ? (
      <Link
        key={label}
        href={href(n)}
        className={style(Boolean(opts.on), opts.disabled)}
        aria-disabled={opts.disabled || undefined}
        tabIndex={opts.disabled ? -1 : undefined}
        aria-current={opts.on ? "page" : undefined}
        aria-label={label}
      >
        {children}
      </Link>
    ) : (
      <button
        key={label}
        type="button"
        onClick={() => onPage?.(n)}
        disabled={opts.disabled}
        className={style(Boolean(opts.on), opts.disabled)}
        aria-current={opts.on ? "page" : undefined}
        aria-label={label}
      >
        {children}
      </button>
    );
  return (
    <nav aria-label={t("statsView.pages")} className="flex items-center justify-center gap-0.5">
      {to(page - 1, t("statsView.previousPage"), <ChevronLeft className="size-4" />, { disabled: page === 1 })}
      {pageLinks(page, pages).map((n, i) =>
        n === "gap" ? (
          <span key={`gap-${i}`} aria-hidden className="w-6 text-center text-white/35">
            …
          </span>
        ) : (
          to(n, t("statsView.pageN", { n }), n, { on: n === page })
        ),
      )}
      {to(page + 1, t("statsView.nextPage"), <ChevronRight className="size-4" />, { disabled: page === pages })}
    </nav>
  );
}

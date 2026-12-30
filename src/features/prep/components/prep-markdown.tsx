"use client";

import { TriangleAlert } from "lucide-react";
import { Children, memo } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { normalizeUrl } from "../sections";

/**
 * A prep's Markdown in the site's type: headings, lists, tables and links. Links the research didn't turn up
 * are marked, since the model must only use addresses it actually found. Raw HTML is never rendered.
 */
export const PrepMarkdown = memo(function PrepMarkdown({
  markdown,
  known,
  className,
}: {
  markdown: string;
  /** Normalized addresses the research found (see normalizeUrl); undefined while still unknown. */
  known?: Set<string>;
  className?: string;
}) {
  const { t } = useI18n();
  const components: Components = {
    h1: ({ children }) => <h3 className="mt-6 mb-2 text-lg font-bold first:mt-0">{children}</h3>,
    h2: ({ children }) => <h3 className="mt-6 mb-2 text-base font-bold text-court-300 first:mt-0">{children}</h3>,
    h3: ({ children }) => <h4 className="mt-4 mb-1.5 font-semibold first:mt-0">{children}</h4>,
    h4: ({ children }) => <h4 className="mt-3 mb-1 font-semibold first:mt-0">{children}</h4>,
    p: ({ children }) => <p className="my-2 leading-7 whitespace-pre-line first:mt-0 last:mb-0">{children}</p>,
    // A list in an item doesn't take on its whitespace-pre-line, or the newlines between its items would open
    // blank lines.
    ul: ({ children }) => (
      <ul className="my-2 list-disc space-y-1.5 pl-5 whitespace-normal marker:text-white/35">{children}</ul>
    ),
    ol: ({ children }) => (
      <ol className="my-2 list-decimal space-y-3 pl-6 whitespace-normal marker:font-semibold marker:text-white/50">
        {children}
      </ol>
    ),
    // Line breaks inside an item show (a question's "意图：" line); the bare newlines between its paragraphs
    // and a nested list don't, or they would open blank lines.
    li: ({ children }) => (
      <li className="pl-1 leading-7 whitespace-pre-line [&>p]:my-1">
        {Children.toArray(children).filter((c) => !(typeof c === "string" && c.trim() === ""))}
      </li>
    ),
    strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
    blockquote: ({ children }) => (
      <blockquote className="my-3 rounded-r-2xl border-l-2 border-court-400/70 bg-white/[0.04] px-4 py-2 text-white/75">
        {children}
      </blockquote>
    ),
    hr: () => <hr className="my-5 border-white/10" />,
    table: ({ children }) => (
      <div className="my-3 overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full text-left text-sm">{children}</table>
      </div>
    ),
    th: ({ children }) => <th className="bg-white/[0.04] px-3 py-2 font-semibold whitespace-nowrap">{children}</th>,
    td: ({ children }) => <td className="border-t border-white/5 px-3 py-2 align-top">{children}</td>,
    code: ({ children }) => <code className="rounded bg-white/10 px-1 py-0.5 text-[0.9em]">{children}</code>,
    a: ({ href, children }) => {
      if (!href || !/^https?:\/\//i.test(href)) return <span>{children}</span>;
      const unverified = known !== undefined && !known.has(normalizeUrl(href));
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          // All text, no boxes (a flex box or an SVG icon may always break after it): the punctuation after a link
          // stays on its line, not alone on the next.
          className="group font-medium wrap-anywhere text-sky-400"
        >
          <span className="underline decoration-sky-400/40 underline-offset-2 group-hover:decoration-sky-400">
            {children}
          </span>
          {unverified ? (
            <span
              title={t("prep.unverifiedLink")}
              className="ml-0.5 inline-flex items-center gap-0.5 self-center rounded-full bg-gold-400/15 px-1.5 text-[11px] font-semibold text-gold-400 no-underline"
            >
              <TriangleAlert className="size-3" aria-hidden />
              {t("prep.unverified")}
            </span>
          ) : (
            <span className="ml-0.5 text-[0.8em] opacity-60" aria-hidden>
              ↗
            </span>
          )}
        </a>
      );
    },
  };
  return (
    <div className={cn("text-[15px] text-white/85", className)}>
      <Markdown remarkPlugins={[remarkGfm]} components={components}>
        {markdown}
      </Markdown>
    </div>
  );
});

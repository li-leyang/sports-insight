"use client";

import { useEffect, useRef } from "react";

/**
 * Google's Search Suggestions for a grounded answer, shown exactly as Google sent them (the Gemini API terms
 * require them, unmodified, with the answer). They come as HTML with their own styles, so they go in a shadow
 * root: their styles stay in, and the site's stay out. A suggestion opens Google's results in a new tab, so the
 * prep stays open. The HTML was checked for anything that could run script before it was saved (safeSuggestions).
 */
export function SearchSuggestions({ html, label }: { html: string; label: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const root = el.shadowRoot ?? el.attachShadow({ mode: "open" });
    root.innerHTML = html;
    const open = (event: Event) => {
      const link = event.composedPath().find((n): n is HTMLAnchorElement => n instanceof HTMLAnchorElement);
      if (!link?.href || !/^https:\/\//.test(link.href)) return;
      event.preventDefault();
      window.open(link.href, "_blank", "noopener,noreferrer");
    };
    root.addEventListener("click", open);
    return () => root.removeEventListener("click", open);
  }, [html]);
  return <div ref={host} role="group" aria-label={label} className="min-h-11 overflow-hidden rounded-lg" />;
}

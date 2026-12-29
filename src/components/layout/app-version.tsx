"use client";

import { ExternalLink } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { intlLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import {
  BUILD,
  type BuildInfo,
  commitUrl,
  isNewBuild,
  parseBuildInfo,
  releaseUrl,
  shortSha,
  versionLabel,
} from "@/lib/version";

/**
 * Notices a new deploy while a page (or the installed app) stays open: asks `/api/version` when the page comes
 * back into view, at most once a minute, with no polling in between. Shared by every badge on the page.
 */
const THROTTLE = 60_000;
let latest: BuildInfo | null = null;
let lastCheck = -Infinity;
const listeners = new Set<() => void>();

async function check() {
  if (latest || document.visibilityState !== "visible" || Date.now() - lastCheck < THROTTLE) return;
  lastCheck = Date.now();
  try {
    const res = await fetch("/api/version", { cache: "no-store" });
    const server = res.ok ? parseBuildInfo(await res.json()) : undefined;
    if (server && isNewBuild(BUILD, server)) {
      latest = server;
      // From now on, following a link loads the new build instead of navigating inside the old one.
      document.addEventListener("click", loadFresh, true);
      listeners.forEach((notify) => notify());
    }
  } catch {
    // Offline or a flaky network: try again next time.
  }
}

/** Turns a click on a link within the app into a full page load. */
function loadFresh(event: MouseEvent) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  const link = (event.target as Element | null)?.closest?.("a[href]");
  if (
    !(link instanceof HTMLAnchorElement) ||
    (link.target && link.target !== "_self") ||
    link.hasAttribute("download")
  ) {
    return;
  }
  const url = new URL(link.href);
  if (url.origin !== location.origin) return;
  if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
  event.preventDefault();
  event.stopPropagation();
  location.assign(url);
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    void check();
  }
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
    }
  };
}

const pill =
  "relative inline-flex h-5 max-w-full min-w-0 items-center gap-1 rounded-full px-2 text-[11px] leading-none font-medium tabular-nums whitespace-nowrap ring-1 transition-colors ring-inset after:absolute after:-inset-2.5";

/**
 * The deployed version, e.g. "v0.1.3", in a small badge by the logo. Tap for the commit, the deploy time and
 * links to GitHub. When a newer deploy is live, the badge turns orange with a dot, shows the new version and
 * reloads into it on a tap.
 * `compact` (the phone header) opens the details as a panel under the header, like the account menu.
 */
export function AppVersion({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { locale, t } = useI18n();
  const newer = useSyncExternalStore(
    subscribe,
    () => latest,
    () => null,
  );
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const label = versionLabel(BUILD.version);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  if (newer) {
    const next = versionLabel(newer.version);
    return (
      <div className={cn("relative flex min-w-0", className)}>
        <button
          type="button"
          onClick={() => location.reload()}
          aria-label={t("version.updatedAria", { version: next })}
          title={t("version.updatedAria", { version: next })}
          data-testid="app-version"
          data-version={newer.version}
          className={cn(pill, "bg-court-500/15 text-court-400 ring-court-500/40 hover:bg-court-500/25")}
        >
          {/* Same size as the plain badge, so it fits wherever that did; the dot and the color mark the update. */}
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-court-500 ring-2 ring-ink-950"
          />
          <span className="truncate">{next}</span>
        </button>
      </div>
    );
  }

  const release = releaseUrl(BUILD.version);
  return (
    <div ref={root} className={cn("relative flex min-w-0", className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={t("version.aria", { version: label })}
        title={BUILD.commit ? `${label} · ${shortSha(BUILD.commit)}` : label}
        data-testid="app-version"
        data-version={BUILD.version}
        className={cn(
          pill,
          "text-white/50 ring-white/12 hover:text-white/80 hover:ring-white/25",
          open && "text-white/80 ring-white/25",
        )}
      >
        <span className="truncate">{label}</span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={t("version.title")}
          className={cn(
            "z-50 w-64 rounded-2xl bg-ink-900 p-4 text-sm shadow-[var(--shadow-glow)] ring-1 ring-white/10",
            compact ? "fixed top-[4.5rem] left-3" : "absolute top-full left-0 mt-2.5",
          )}
        >
          <p className="text-xs text-white/50">{t("version.title")}</p>
          <p className="mt-0.5 font-semibold tabular-nums">{label}</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
            {BUILD.commit && (
              <>
                <dt className="text-white/50">{t("version.commit")}</dt>
                <dd>
                  <a
                    href={commitUrl(BUILD.commit)}
                    target="_blank"
                    rel="noreferrer"
                    title={t("version.viewCommit")}
                    className="inline-flex items-center gap-1 font-mono text-court-400 hover:underline"
                  >
                    {shortSha(BUILD.commit)}
                    <ExternalLink className="size-3" aria-hidden />
                  </a>
                </dd>
              </>
            )}
            {BUILD.builtAt && (
              <>
                <dt className="text-white/50">{t("version.built")}</dt>
                <dd>
                  <time dateTime={BUILD.builtAt}>
                    {new Intl.DateTimeFormat(intlLocale[locale], { dateStyle: "medium", timeStyle: "short" }).format(
                      new Date(BUILD.builtAt),
                    )}
                  </time>
                </dd>
              </>
            )}
          </dl>
          {release && (
            <a
              href={release}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-court-400 hover:underline"
            >
              {t("version.viewRelease")}
              <ExternalLink className="size-3" aria-hidden />
            </a>
          )}
        </div>
      )}
    </div>
  );
}

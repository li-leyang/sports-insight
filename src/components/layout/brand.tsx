import Link from "next/link";
import { getLocale, getT } from "@/i18n/server";
import { localePath } from "@/i18n/paths";
import { cn } from "@/lib/cn";
import { BUILD, shortSha, versionLabel } from "@/lib/version";

/** The basketball app icon. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-court-500 to-sun text-night shadow-[0_8px_24px_-8px_rgb(255_107_44/0.9)] [&>svg]:size-6",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3v18M5.6 5.6c3.5 3.5 3.5 9.3 0 12.8M18.4 5.6c-3.5 3.5-3.5 9.3 0 12.8" />
      </svg>
    </span>
  );
}

/**
 * App icon and name, with the deployed version right after the name. `compact` (the phone header) drops the
 * tagline, and on narrow phones the name, to leave room for Trending, the account and the language; the
 * version then sits beside the icon, unless even that doesn't fit (the narrowest phones).
 */
export async function Brand({ compact = false }: { compact?: boolean }) {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  return (
    <Link
      href={localePath(locale)}
      aria-label={t("app.name")}
      // The sidebar's name and version run a little into its right padding, so the name is never cut short.
      className={cn("flex min-w-0 items-center gap-3", compact ? "@container flex-1" : "-mr-6")}
    >
      <BrandMark />
      <span className="min-w-0 leading-tight">
        <span className="flex min-w-0 items-baseline gap-1.5">
          {/* Narrow phones have room for the icon only, next to Trending, the account and the language. */}
          <span className={cn("truncate font-bold tracking-tight", compact && "hidden min-[440px]:block")}>
            {t("app.name")}
          </span>
          <AppVersion className={compact ? "hidden @min-[5.5rem]:inline" : undefined} />
        </span>
        {!compact && <span className="block text-xs text-white/50">{t("app.tagline")}</span>}
      </span>
    </Link>
  );
}

/** The deployed version, e.g. "v0.1.3", in small muted text; the tooltip names the commit. */
function AppVersion({ className }: { className?: string }) {
  const label = versionLabel(BUILD.version);
  return (
    <span
      data-testid="app-version"
      title={BUILD.commit ? `${label} · ${shortSha(BUILD.commit)}` : label}
      className={cn("shrink-0 text-[11px] font-medium text-white/40 tabular-nums", className)}
    >
      {label}
    </span>
  );
}

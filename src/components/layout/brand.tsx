import Link from "next/link";
import { getLocale, getT } from "@/i18n/server";
import { localePath } from "@/i18n/paths";
import { cn } from "@/lib/cn";
import { AppVersion } from "./app-version";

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
 * App icon and name, with the deployed version. `compact` (the phone header) drops the tagline, and on narrow
 * phones the name, to leave room for Trending, the account and the language; the version sits beside it.
 * On desktop the version is a third line, under the name and tagline.
 */
export async function Brand({ compact = false }: { compact?: boolean }) {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  return (
    // The version is a button of its own, so it sits next to the home link rather than inside it.
    <div
      className={cn(
        "flex min-w-0",
        // On phones the name gives way to the version; on the narrowest ones, where even the icon and the
        // version don't fit, the version is left out rather than pushing the buttons over.
        compact ? "@container flex-1 items-center gap-2" : "flex-col gap-1",
      )}
    >
      <Link
        href={localePath(locale)}
        aria-label={t("app.name")}
        className={cn("flex min-w-10 items-center gap-3", compact && "max-w-max grow basis-0")}
      >
        <BrandMark />
        {/* Narrow phones have room for the icon only, next to Trending, the account and the language. */}
        <span className={cn("min-w-0 leading-tight", compact && "hidden min-[440px]:block")}>
          <span className="block truncate font-bold tracking-tight">{t("app.name")}</span>
          {!compact && <span className="block text-xs text-white/50">{t("app.tagline")}</span>}
        </span>
      </Link>
      <AppVersion compact={compact} className={compact ? "hidden @min-[6.5rem]:flex" : "ml-[52px]"} />
    </div>
  );
}

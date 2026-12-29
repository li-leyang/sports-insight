import Link from "next/link";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import { cn } from "@/lib/cn";

/** "Privacy · Terms": the public policy pages, linked from the sign-in page, the account menu and Profile. */
export async function LegalLinks({ className }: { className?: string }) {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  return (
    <nav aria-label={t("legal.links")} className={cn("flex items-center gap-2 text-xs text-white/45", className)}>
      <Link
        href={localePath(locale, "/privacy")}
        className="rounded-md px-1.5 py-2 hover:text-white/80 hover:underline"
      >
        {t("legal.privacy")}
      </Link>
      <span aria-hidden>·</span>
      <Link href={localePath(locale, "/terms")} className="rounded-md px-1.5 py-2 hover:text-white/80 hover:underline">
        {t("legal.terms")}
      </Link>
    </nav>
  );
}

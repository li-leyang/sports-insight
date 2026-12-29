import { Search } from "lucide-react";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import type { SocialAccounts } from "@/lib/social-accounts";

const glyph = "size-4 shrink-0";

/** Instagram's glyph; lucide has no brand icons. */
function InstagramGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={glyph}
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

/** The X logo. */
function XGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={glyph}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function Pill({
  href,
  label,
  children,
  className,
}: {
  href: string;
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      title={label}
      className={cn("inline-flex items-center gap-1.5 rounded-full bg-black/30 px-3 py-1 hover:bg-black/45", className)}
    >
      {children}
    </a>
  );
}

/** A Weibo user ID is all digits and lives under /u/; a custom name sits right after the domain. */
const weiboUrl = (account: string) =>
  `https://weibo.com/${/^\d+$/.test(account) ? "u/" : ""}${encodeURIComponent(account)}`;

/** Weibo and Douyin searches for people and teams, in Chinese, shown when there is no known account. */
const searchClass = "bg-transparent text-white/75 ring-1 ring-white/25 hover:bg-white/10";

/**
 * Pills linking to a team's or player's official Instagram, X and Weibo accounts, each opening in a new
 * tab. An account that isn't known renders nothing, except Weibo: there, and for Douyin (which has no
 * known accounts at all), a "search" pill opens the platform's user search for `searchName`, the Chinese name.
 * Meant for the dark hero headers.
 */
export function SocialLinks({
  accounts,
  searchName,
  t,
  className,
}: {
  accounts: SocialAccounts;
  searchName: string;
  t: Translate;
  className?: string;
}) {
  const { instagram, x, weibo } = accounts;
  return (
    <>
      {instagram && (
        <Pill
          href={`https://www.instagram.com/${encodeURIComponent(instagram)}/`}
          label={t("common.officialInstagram")}
          className={className}
        >
          <InstagramGlyph />
          <span className="sr-only">{t("common.officialInstagram")}: </span>@{instagram}
        </Pill>
      )}
      {x && (
        <Pill href={`https://x.com/${encodeURIComponent(x)}`} label={t("common.officialX")} className={className}>
          <XGlyph />
          <span className="sr-only">{t("common.officialX")}: </span>@{x}
        </Pill>
      )}
      {weibo ? (
        <Pill href={weiboUrl(weibo)} label={t("common.officialWeibo")} className={className}>
          <span className="sr-only">{t("common.officialWeibo")}: </span>
          {t("common.weibo")}
          {!/^\d+$/.test(weibo) && <span className="text-white/60"> {weibo}</span>}
        </Pill>
      ) : (
        <Pill
          href={`https://s.weibo.com/user?q=${encodeURIComponent(searchName)}`}
          label={t("common.searchWeibo")}
          className={cn(searchClass, className)}
        >
          <Search className="size-3.5" aria-hidden />
          {t("common.searchWeibo")}
        </Pill>
      )}
      <Pill
        href={`https://www.douyin.com/search/${encodeURIComponent(searchName)}?type=user`}
        label={t("common.searchDouyin")}
        className={cn(searchClass, className)}
      >
        <Search className="size-3.5" aria-hidden />
        {t("common.searchDouyin")}
      </Pill>
    </>
  );
}

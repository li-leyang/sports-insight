import { LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { getProfile } from "@/features/profile/api";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";
import { signOut } from "../actions";

/** Avatar with a sign-out menu. Shows nothing when signed out. */
export async function AccountMenu() {
  const [user, t, locale] = await Promise.all([getCurrentUser(), getT(), getLocale()]);
  if (!user) return null;
  const { displayName } = await getProfile(user.id);
  const initial = (displayName ?? user.email ?? "?").charAt(0).toUpperCase();
  return (
    <details className="group relative">
      <summary
        aria-label={user.email}
        className="grid size-10 cursor-pointer list-none place-items-center rounded-full bg-gradient-to-br from-sky-400 to-violet-400 font-bold text-ink-950 [&::-webkit-details-marker]:hidden"
      >
        {initial}
      </summary>
      <div className="absolute right-0 z-50 mt-2 w-64 rounded-2xl bg-ink-900/95 glass p-2">
        <div className="px-3 py-2">
          {displayName && <p className="truncate font-semibold">{displayName}</p>}
          <p className="truncate text-sm text-white/55">{user.email}</p>
        </div>
        <Link
          href={localePath(locale, "/profile")}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 font-medium hover:bg-white/10"
        >
          <UserRound className="size-4" /> {t("profile.menu")}
        </Link>
        <form action={signOut.bind(null, locale)}>
          <button
            type="submit"
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left font-medium hover:bg-white/10"
          >
            <LogOut className="size-4" /> {t("common.signOut")}
          </button>
        </form>
      </div>
    </details>
  );
}

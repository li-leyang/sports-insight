import { LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LegalLinks } from "@/features/legal/components/legal-links";
import { getProfile } from "@/features/profile/api";
import { InstallMenuItem } from "@/features/pwa/components/install-app";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";
import { signOut } from "../actions";
import { SignOutForm } from "./sign-out-form";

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
        className="grid size-10 cursor-pointer list-none place-items-center rounded-full bg-gradient-to-br from-[#5ab8ff] to-[#a78bfa] font-bold text-night [&::-webkit-details-marker]:hidden"
      >
        {initial}
      </summary>
      {/* Opaque, so the page doesn't show through; across the screen on phones, where the avatar sits mid-bar. */}
      <div className="fixed top-[calc(4.5rem+env(safe-area-inset-top))] right-[calc(0.75rem+env(safe-area-inset-right))] left-[calc(0.75rem+env(safe-area-inset-left))] z-50 rounded-2xl bg-ink-900 p-2 shadow-[var(--shadow-glow)] ring-1 ring-white/10 sm:absolute sm:top-auto sm:right-0 sm:left-auto sm:mt-2 sm:w-64">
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
        {/* The top bar has the switch from tablets up; on phones it is here. */}
        <ThemeToggle row className="sm:hidden" />
        <InstallMenuItem />
        <SignOutForm signOut={signOut.bind(null, locale)}>
          <button
            type="submit"
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left font-medium hover:bg-white/10"
          >
            <LogOut className="size-4" /> {t("common.signOut")}
          </button>
        </SignOutForm>
        <LegalLinks className="mt-1 border-t border-white/10 px-2 pt-2" />
      </div>
    </details>
  );
}

import { LogOut } from "lucide-react";
import { getLocale, getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/auth";
import { signOut } from "../actions";

/** Avatar with a sign-out menu. Shows nothing when signed out. */
export async function AccountMenu() {
  const [user, t, locale] = await Promise.all([getCurrentUser(), getT(), getLocale()]);
  if (!user) return null;
  const initial = (user.email ?? "?").charAt(0).toUpperCase();
  return (
    <details className="group relative">
      <summary
        aria-label={user.email}
        className="grid size-10 cursor-pointer list-none place-items-center rounded-full bg-gradient-to-br from-sky-400 to-violet-400 font-bold text-ink-950 [&::-webkit-details-marker]:hidden"
      >
        {initial}
      </summary>
      <div className="absolute right-0 bottom-auto z-50 mt-2 w-64 rounded-2xl bg-ink-900/95 p-2 glass lg:right-auto lg:bottom-full lg:left-0 lg:mb-2">
        <p className="truncate px-3 py-2 text-sm text-white/55">{user.email}</p>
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

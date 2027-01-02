import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { AccountMenu } from "@/features/auth/components/account-menu";
import { OfflineSession } from "@/features/pwa/components/offline-session";
import { offlineUserKey } from "@/features/pwa/offline-bundle";
import { localePath } from "@/i18n/paths";
import { getLocale } from "@/i18n/server";
import { getAllowedUser, getCurrentUser } from "@/lib/auth";

/**
 * Everything behind sign-in. The proxy redirects signed-out visitors first; `SignedIn` is the server-side check.
 *
 * The check sits beside the page, not around it, so the page's own frame (its title, tabs and skeletons) is
 * part of the prerendered shell and its data is read while the allowlist is checked, not after.
 * Nothing private depends on it: the proxy only lets a signed-in session through, and every personal or brief
 * table only answers a signed-in email on the allowlist (row-level security, supabase/migrations/0002 and
 * 0015). A signed-in email taken off the list may see the public NBA numbers stream in before it is signed out.
 */
export default function AppLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <AppShell
      account={
        // As big as the avatar, so the buttons beside it don't move when it arrives.
        <Suspense fallback={<span aria-hidden className="size-10 shrink-0" />}>
          <AccountMenu />
        </Suspense>
      }
    >
      {children}
      <Suspense>
        <SignedIn />
      </Suspense>
      <Suspense>
        <Offline />
      </Suspense>
    </AppShell>
  );
}

async function SignedIn() {
  const [user, allowed, locale] = await Promise.all([getCurrentUser(), getAllowedUser(), getLocale()]);
  if (!user) redirect(localePath(locale, "/login"));
  // Signed in, but the email was taken off the list: sign out first so the sign-in page doesn't bounce back.
  if (!allowed) redirect(localePath(locale, "/auth/signout?reason=notAllowed"));
  return null;
}

/** Tells the service worker whose pages it keeps for offline (src/features/pwa/service-worker.js). */
async function Offline() {
  const user = await getCurrentUser();
  return user ? <OfflineSession userKey={offlineUserKey(user.id)} /> : null;
}

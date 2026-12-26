import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { AccountMenu } from "@/features/auth/components/account-menu";
import { localePath } from "@/i18n/paths";
import { getLocale } from "@/i18n/server";
import { getAllowedUser, getCurrentUser } from "@/lib/auth";

/** Everything behind sign-in. The proxy redirects signed-out visitors first; this is the server-side check. */
export default function AppLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <AppShell
      account={
        <Suspense>
          <AccountMenu />
        </Suspense>
      }
    >
      <Suspense fallback={<Skeleton className="h-72 rounded-[2rem]" />}>
        <SignedIn>{children}</SignedIn>
      </Suspense>
    </AppShell>
  );
}

async function SignedIn({ children }: { children: ReactNode }) {
  const [user, allowed, locale] = await Promise.all([getCurrentUser(), getAllowedUser(), getLocale()]);
  if (!user) redirect(localePath(locale, "/login"));
  // Signed in, but the email was taken off the list: sign out first so the sign-in page doesn't bounce back.
  if (!allowed) redirect(localePath(locale, "/auth/signout?reason=notAllowed"));
  return children;
}

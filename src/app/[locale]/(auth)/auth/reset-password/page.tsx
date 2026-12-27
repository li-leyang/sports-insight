import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PasswordForm } from "@/features/auth/components/password-form";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import { getAllowedUser } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("auth.newPasswordTitle") };
}

/** Where a password reset link lands: the link has signed the user in, so they only pick a new password. */
export default function ResetPasswordPage() {
  return (
    <Card className="mx-auto w-full max-w-md">
      <Suspense fallback={<Skeleton className="h-[300px] rounded-2xl" />}>
        <ResetPassword />
      </Suspense>
    </Card>
  );
}

async function ResetPassword() {
  const [user, t, locale] = await Promise.all([getAllowedUser(), getT(), getLocale()]);
  // Opened without a valid link, or by an email that is no longer on the list.
  if (!user) redirect(`${localePath(locale, "/login")}?error=link`);
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{t("auth.newPasswordTitle")}</h1>
      <p className="mt-1 text-sm text-pretty text-white/60">{t("auth.newPasswordBody")}</p>
      {/* On its own line, so a long address never breaks at a hyphen. */}
      <p className="mt-1 mb-6 truncate text-sm font-medium text-white/85" title={user.email}>
        {user.email}
      </p>
      <PasswordForm then="home" />
    </>
  );
}

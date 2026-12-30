import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { PasswordForm } from "@/features/auth/components/password-form";
import { RequireUser } from "@/features/auth/components/require-user";
import { LegalLinks } from "@/features/legal/components/legal-links";
import { getProfile } from "@/features/profile/api";
import { StyleEditor } from "@/features/postgame/components/style-editor";
import { EMPTY_STYLE } from "@/features/postgame/inputs";
import { loadStyle } from "@/features/postgame/page-data";
import { ProfileForm } from "@/features/profile/components/profile-form";
import { getPushState } from "@/features/push/api";
import { PushSettingsCard } from "@/features/push/components/push-controls";
import { cityName } from "@/i18n/names";
import { getLocale, getT } from "@/i18n/server";
import type { CurrentUser } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("profile.title") };
}

export default async function ProfilePage() {
  const t = await getT();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={t("profile.title")} subtitle={t("profile.subtitle")} />
      <Suspense fallback={<Skeleton className="h-[860px] rounded-[var(--radius-card)]" />}>
        <RequireUser>{(user) => <ProfileContent user={user} />}</RequireUser>
      </Suspense>
    </div>
  );
}

async function ProfileContent({ user }: { user: CurrentUser }) {
  const [profile, t, locale, push, style] = await Promise.all([
    getProfile(user.id),
    getT(),
    getLocale(),
    getPushState(),
    loadStyle(),
  ]);
  return (
    <div className="grid gap-6">
      <ProfileForm
        values={{
          email: user.email,
          homeCity: cityName(profile.home.name, locale),
          displayName: profile.displayName,
          phone: profile.phone,
          unitedNumber: profile.united?.number,
          unitedStatus: profile.united?.status,
          marriottNumber: profile.marriott?.number,
          marriottStatus: profile.marriott?.status,
        }}
      />
      <PushSettingsCard state={push} />
      {style !== undefined && (
        <StyleEditor initial={style === "not_ready" ? EMPTY_STYLE : style} notReady={style === "not_ready"} />
      )}
      {/* Its own form: a browser can't nest it inside the details form. */}
      <Card>
        <CardHeader title={t("auth.changePassword")} />
        <p className="-mt-2 mb-5 text-sm text-white/55">{t("auth.changePasswordHint")}</p>
        <PasswordForm then="stay" />
      </Card>
      <LegalLinks className="justify-center" />
    </div>
  );
}

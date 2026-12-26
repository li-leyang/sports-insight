import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireUser } from "@/features/auth/components/require-user";
import { getProfile } from "@/features/profile/api";
import { ProfileForm } from "@/features/profile/components/profile-form";
import { getT } from "@/i18n/server";
import type { CurrentUser } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("profile.title") };
}

export default async function ProfilePage() {
  const t = await getT();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={t("profile.title")} subtitle={t("profile.subtitle")} />
      <Suspense fallback={<Skeleton className="h-[560px] rounded-[var(--radius-card)]" />}>
        <RequireUser>{(user) => <ProfileContent user={user} />}</RequireUser>
      </Suspense>
    </div>
  );
}

async function ProfileContent({ user }: { user: CurrentUser }) {
  const profile = await getProfile(user.id);
  return (
    <ProfileForm
      values={{
        email: user.email,
        displayName: profile.displayName,
        phone: profile.phone,
        unitedNumber: profile.united?.number,
        unitedStatus: profile.united?.status,
        marriottNumber: profile.marriott?.number,
        marriottStatus: profile.marriott?.status,
      }}
    />
  );
}

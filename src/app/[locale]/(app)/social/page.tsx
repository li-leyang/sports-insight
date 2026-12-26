import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireUser } from "@/features/auth/components/require-user";
import { getSocialAccounts } from "@/features/social/api";
import { SocialView } from "@/features/social/components/social-view";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("social.title") };
}

export default async function SocialPage() {
  const t = await getT();
  return (
    <>
      <PageHeader title={t("social.title")} subtitle={t("social.subtitle")} />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <RequireUser>{() => <SocialContent />}</RequireUser>
      </Suspense>
    </>
  );
}

async function SocialContent() {
  return <SocialView accounts={await getSocialAccounts()} />;
}

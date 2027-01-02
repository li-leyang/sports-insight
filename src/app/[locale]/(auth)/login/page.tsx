import { CalendarDays, ChartNoAxesColumn, PlugZap, Share2 } from "lucide-react";
import type { Metadata } from "next";
import { type ReactNode, Suspense } from "react";
import { BrandMark } from "@/components/layout/brand-mark";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { AuthPanel } from "@/features/auth/components/auth-panel";
import { LoginBackdrop } from "@/features/auth/components/login-backdrop";
import { ForgetOfflineData } from "@/features/pwa/components/forget-offline";
import { getT } from "@/i18n/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("auth.signIn") };
}

/** The signed-out landing: what the app is, and the invite-only sign-in form. */
export default async function LoginPage({ searchParams }: PageProps<"/[locale]/login">) {
  const t = await getT();
  return (
    <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:grid-rows-[auto_auto] lg:gap-x-16 lg:gap-y-8">
      <LoginBackdrop />
      {/* Signed out: nothing kept for offline stays on the phone. */}
      <ForgetOfflineData />
      <section className="lg:self-end">
        <BrandMark className="size-12 rounded-[1.1rem] sm:size-14 sm:rounded-[1.25rem] [&>svg]:size-7 sm:[&>svg]:size-8" />
        <h1 className="mt-5 text-4xl font-bold tracking-tight text-balance sm:mt-6 sm:text-5xl">{t("app.name")}</h1>
        <p className="mt-2 text-sm font-medium tracking-wide text-gold-400 uppercase">{t("app.tagline")}</p>
        <p className="mt-4 max-w-xl text-lg text-pretty text-white/70">{t("auth.pitch")}</p>
      </section>
      <Card className="w-full max-w-md justify-self-center bg-card/85 lg:row-span-2 lg:self-center lg:justify-self-end">
        {getSupabaseEnv() ? (
          <>
            <Suspense fallback={<Skeleton className="h-[372px] rounded-2xl" />}>
              <SignInFromQuery searchParams={searchParams} />
            </Suspense>
            <p className="mt-6 text-xs text-white/45">{t("auth.inviteOnly")}</p>
          </>
        ) : (
          <EmptyState icon={<PlugZap />} title={t("auth.notConfigured")} body={t("auth.notConfiguredBody")} />
        )}
      </Card>
      <ul className="grid gap-4 lg:self-start">
        <Feature icon={<ChartNoAxesColumn />} title={t("auth.featurePrepTitle")} body={t("auth.featurePrepBody")} />
        <Feature icon={<CalendarDays />} title={t("auth.featurePlanTitle")} body={t("auth.featurePlanBody")} />
        <Feature icon={<Share2 />} title={t("auth.featureSocialTitle")} body={t("auth.featureSocialBody")} />
      </ul>
    </div>
  );
}

async function SignInFromQuery({ searchParams }: Pick<PageProps<"/[locale]/login">, "searchParams">) {
  const { next, error } = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const reason = first(error);
  return (
    <AuthPanel next={first(next) ?? ""} notice={reason === "link" || reason === "notAllowed" ? reason : undefined} />
  );
}

function Feature({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <li className="flex gap-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-court-500/15 text-court-400 [&>svg]:size-5">
        {icon}
      </span>
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-pretty text-white/60">{body}</span>
      </span>
    </li>
  );
}

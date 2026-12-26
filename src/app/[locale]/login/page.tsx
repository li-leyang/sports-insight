import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("auth.signIn") };
}

export default async function LoginPage() {
  const t = await getT();
  return (
    <div className="mx-auto grid max-w-md gap-6 pt-6 sm:pt-16">
      <div className="text-center">
        <h1 className="text-4xl font-bold tracking-tight">{t("auth.title")}</h1>
        <p className="mt-2 text-white/60">{t("auth.body")}</p>
      </div>
      <Card>
        <SignInForm />
      </Card>
    </div>
  );
}

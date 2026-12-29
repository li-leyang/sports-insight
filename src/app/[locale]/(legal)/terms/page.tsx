import type { Metadata } from "next";
import { LegalDocumentView } from "@/features/legal/components/legal-document";
import { termsOfUse } from "@/features/legal/terms";
import { getLocale, getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("legal.termsTitle") };
}

export default async function TermsPage() {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  return <LegalDocumentView title={t("legal.termsTitle")} doc={termsOfUse[locale]} />;
}

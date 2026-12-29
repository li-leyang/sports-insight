import type { Metadata } from "next";
import { LegalDocumentView } from "@/features/legal/components/legal-document";
import { privacyPolicy } from "@/features/legal/privacy";
import { getLocale, getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("legal.privacyTitle") };
}

export default async function PrivacyPage() {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  return <LegalDocumentView title={t("legal.privacyTitle")} doc={privacyPolicy[locale]} />;
}

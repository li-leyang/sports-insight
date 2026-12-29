import { notFound } from "next/navigation";
import { appManifest } from "@/features/pwa/manifest";
import { hasLocale, locales } from "@/i18n/config";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

/** The web app manifest in each language (see `appManifest`). Built once per deploy. */
export async function GET(_request: Request, { params }: RouteContext<"/[locale]/manifest.webmanifest">) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  return new Response(JSON.stringify(appManifest(locale)), {
    headers: { "content-type": "application/manifest+json; charset=utf-8" },
  });
}

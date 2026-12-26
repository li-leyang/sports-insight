import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import { locale as rootLocale } from "next/root-params";
import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { TimeZoneSync } from "@/components/layout/time-zone-sync";
import { AccountMenu } from "@/features/auth/components/account-menu";
import { hasLocale, locales } from "@/i18n/config";
import { I18nProvider } from "@/i18n/client";
import { getMessages } from "@/i18n/messages";
import "../globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const value = await rootLocale();
  const { app } = getMessages(hasLocale(value) ? value : "en");
  return { title: { default: app.name, template: `%s · ${app.name}` }, description: app.tagline };
}

export const viewport: Viewport = {
  themeColor: "#05070f",
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  const value = await rootLocale();
  if (!hasLocale(value)) notFound();
  return (
    <html lang={value === "zh" ? "zh-CN" : "en"} className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
      <body>
        <I18nProvider locale={value}>
          <TimeZoneSync />
          <AppShell
            account={
              <Suspense>
                <AccountMenu />
              </Suspense>
            }
          >
            {children}
          </AppShell>
        </I18nProvider>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import { locale as rootLocale } from "next/root-params";
import { TimeZoneSync } from "@/components/layout/time-zone-sync";
import { ServiceWorkerUpdates } from "@/features/pwa/components/service-worker-updates";
import { INSTALL_SCRIPT } from "@/features/pwa/install";
import { manifestPath } from "@/features/pwa/manifest";
import { SPLASH_SCREENS, splashMedia } from "@/features/pwa/splash-screens";
import { hasLocale, locales } from "@/i18n/config";
import { I18nProvider } from "@/i18n/client";
import { getMessages } from "@/i18n/messages";
import { THEME_SCRIPT } from "@/lib/theme";
import "../globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const value = await rootLocale();
  const locale = hasLocale(value) ? value : "en";
  const { app } = getMessages(locale);
  return {
    title: { default: app.name, template: `%s · ${app.name}` },
    description: app.tagline,
    applicationName: app.name,
    manifest: manifestPath(locale),
    // Scores, salaries and dates aren't phone numbers.
    formatDetection: { telephone: false, date: false, address: false, email: false },
  };
}

// The theme color and the iPhone status bar follow the saved theme, so THEME_SCRIPT adds them.
export const viewport: Viewport = { viewportFit: "cover" };

export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  const value = await rootLocale();
  if (!hasLocale(value)) notFound();
  const { app } = getMessages(value);
  return (
    <html
      lang={value === "zh" ? "zh-CN" : "en"}
      data-theme="dark"
      // The theme script below may set the saved theme before React loads.
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: INSTALL_SCRIPT }} />
        {/*
          Added to the home screen on iPhone: full screen, its short name under the icon, and a dark launch
          screen instead of white. Not in the metadata's appleWebApp, which always adds a status bar style;
          THEME_SCRIPT adds the one for her theme. The icon is app/apple-icon.png.
        */}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content={app.shortName} />
        {SPLASH_SCREENS.map((screen) => (
          <link
            key={screen.file}
            rel="apple-touch-startup-image"
            href={`/splash/${screen.file}`}
            media={splashMedia(screen)}
          />
        ))}
      </head>
      <body>
        <I18nProvider locale={value}>
          <TimeZoneSync />
          <ServiceWorkerUpdates />
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}

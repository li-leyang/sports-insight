import { Brand } from "@/components/layout/brand";
import { LocaleToggle } from "@/components/layout/locale-toggle";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LegalLinks } from "@/features/legal/components/legal-links";

/**
 * The privacy policy and terms: public, signed in or out (Google's consent screen links them). The brand leads
 * back to the app, which is the sign-in page when signed out.
 */
export default function LegalLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-[max(1rem,env(safe-area-inset-left),env(safe-area-inset-right))] pt-[max(1rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-[max(2rem,env(safe-area-inset-left),env(safe-area-inset-right))] sm:pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1">
          <Brand compact />
        </div>
        <div className="flex shrink-0 gap-2">
          <ThemeToggle />
          <LocaleToggle />
        </div>
      </header>
      <main className="flex-1 py-8 sm:py-10">{children}</main>
      <footer className="flex justify-center">
        <LegalLinks />
      </footer>
    </div>
  );
}

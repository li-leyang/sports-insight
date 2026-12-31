import { LocaleToggle } from "@/components/layout/locale-toggle";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LegalLinks } from "@/features/legal/components/legal-links";

/**
 * Public pages (sign-in): no navigation, just the theme and language switches, and the privacy and terms links
 * at the foot. The page itself carries the brand. Its own stacking context lets a page put a backdrop behind it
 * all (the sign-in page's court) without the body's background covering it.
 */
export default function AuthLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <div className="relative isolate mx-auto flex min-h-dvh max-w-6xl flex-col px-[max(1rem,env(safe-area-inset-left),env(safe-area-inset-right))] pt-[max(1rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-[max(2rem,env(safe-area-inset-left),env(safe-area-inset-right))] sm:pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="flex justify-end gap-2">
        <ThemeToggle />
        <LocaleToggle />
      </header>
      <main className="flex flex-1 flex-col justify-center py-6 sm:py-8">{children}</main>
      <footer className="flex justify-center pt-4">
        <LegalLinks />
      </footer>
    </div>
  );
}

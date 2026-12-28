import { LocaleToggle } from "@/components/layout/locale-toggle";
import { ThemeToggle } from "@/components/layout/theme-toggle";

/** Public pages (sign-in): no navigation, just the theme and language switches. The page itself carries the brand. */
export default function AuthLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 pt-4 pb-12 sm:px-8 sm:pt-6">
      <header className="flex justify-end gap-2">
        <ThemeToggle />
        <LocaleToggle />
      </header>
      <main className="flex flex-1 flex-col justify-center py-6 sm:py-8">{children}</main>
    </div>
  );
}

import { type ReactNode, Suspense } from "react";
import { NotificationBell, TrendingToast } from "@/features/trending/components/trending-alert";
import { Brand } from "./brand";
import { LocaleToggle } from "./locale-toggle";
import { SidebarNav, TabBar } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";

export function AppShell({ children, account }: { children: ReactNode; account?: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1400px]">
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col gap-8 p-6 lg:flex">
        <Brand />
        <SidebarNav />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-ink-950/60 px-4 py-3 backdrop-blur-xl lg:hidden">
          <Brand compact />
          <div className="flex shrink-0 items-center gap-2">
            <Alert />
            <ThemeToggle className="max-sm:hidden" />
            {account}
            <LocaleToggle />
          </div>
        </header>
        <div className="hidden items-center justify-end gap-3 px-10 pt-6 lg:flex">
          <Alert />
          <ThemeToggle />
          {account}
          <LocaleToggle />
        </div>
        <main className="flex-1 px-4 pt-4 pb-32 sm:px-6 lg:px-10 lg:pt-4 lg:pb-16">{children}</main>
      </div>

      <TabBar />
      <Suspense>
        <TrendingToast />
      </Suspense>
    </div>
  );
}

/** The notifications bell. It reads the URL, so it streams in; the placeholder keeps its place. */
function Alert() {
  return (
    <Suspense fallback={<span aria-hidden className="size-10" />}>
      <NotificationBell />
    </Suspense>
  );
}

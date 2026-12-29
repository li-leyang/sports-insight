"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import type { Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { localePath } from "@/i18n/paths";
import { cn } from "@/lib/cn";
import { navItems } from "./nav-items";

function isActive(pathname: string | undefined, locale: Locale, path: string): boolean {
  if (!pathname) return false;
  const full = localePath(locale, path);
  if (path === "/") return pathname === full;
  // Team and player pages live under Players & Teams.
  if (path === "/explore") return /^\/\w+\/(explore|teams|players)(\/|$)/.test(pathname);
  return pathname === full || pathname.startsWith(`${full}/`);
}

const tabs = navItems.filter((item) => !item.sidebarOnly);

function TabBarView({ pathname }: { pathname?: string }) {
  const { locale, t } = useI18n();
  return (
    <nav
      aria-label="Main"
      className="fixed right-[calc(0.75rem+env(safe-area-inset-right))] bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[calc(0.75rem+env(safe-area-inset-left))] z-40 rounded-[1.75rem] bg-ink-900 shadow-[var(--shadow-glow)] lg:hidden"
    >
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map(({ path, label, shortLabel, icon: Icon }) => {
          const active = isActive(pathname, locale, path);
          return (
            <li key={path}>
              <Link
                href={localePath(locale, path)}
                aria-current={active ? "page" : undefined}
                aria-label={t(label)}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition",
                  active ? "text-court-400" : "text-white/55 hover:text-white",
                )}
              >
                <Icon className={cn("size-6 transition", active && "scale-110")} strokeWidth={active ? 2.4 : 1.8} />
                <span className="max-w-full truncate tracking-tight">{t(shortLabel ?? label)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function SidebarView({ pathname }: { pathname?: string }) {
  const { locale, t } = useI18n();
  return (
    <nav aria-label="Main">
      <ul className="grid gap-1">
        {navItems.map(({ path, label, icon: Icon }) => {
          const active = isActive(pathname, locale, path);
          return (
            <li key={path}>
              <Link
                href={localePath(locale, path)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-12 items-center gap-3 rounded-2xl px-4 font-medium transition",
                  active ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white",
                )}
              >
                <Icon className={cn("size-5", active && "text-court-400")} />
                {t(label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ActiveTabBar() {
  return <TabBarView pathname={usePathname()} />;
}

function ActiveSidebar() {
  return <SidebarView pathname={usePathname()} />;
}

/**
 * Bottom tab bar for phones. The current URL is only known at request time,
 * so the plain bar renders first and the highlighted tab streams in.
 */
export function TabBar() {
  return (
    <Suspense fallback={<TabBarView />}>
      <ActiveTabBar />
    </Suspense>
  );
}

/** Left sidebar navigation for tablets and desktops. */
export function SidebarNav() {
  return (
    <Suspense fallback={<SidebarView />}>
      <ActiveSidebar />
    </Suspense>
  );
}

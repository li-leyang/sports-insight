"use client";

import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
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
  // A game's interview workspace lives under Post-game.
  if (path === "/postgame" && /^\/\w+\/games\/\d+\/postgame(\/|$)/.test(pathname)) return true;
  return pathname === full || pathname.startsWith(`${full}/`);
}

const tabs = navItems.filter((item) => item.tab);
const more = navItems.filter((item) => !item.tab);

const tabClass = (active: boolean) =>
  cn(
    "flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition",
    active ? "text-court-400" : "text-white/55 hover:text-white",
  );

/**
 * The phone tab bar: the four most used pages, and More, which opens a sheet with every other page (the sidebar's
 * full list), so each page is one or two taps away and every tab is wide enough to tap.
 */
function TabBarView({ pathname }: { pathname?: string }) {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const moreActive = more.some(({ path }) => isActive(pathname, locale, path));
  return (
    <nav
      aria-label="Main"
      className="fixed right-[calc(0.75rem+env(safe-area-inset-right))] bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[calc(0.75rem+env(safe-area-inset-left))] z-40 rounded-[1.75rem] bg-ink-900 shadow-[var(--shadow-glow)] lg:hidden"
    >
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}>
        {tabs.map(({ path, label, shortLabel, icon: Icon }) => {
          const active = isActive(pathname, locale, path);
          return (
            <li key={path}>
              <Link
                href={localePath(locale, path)}
                aria-current={active ? "page" : undefined}
                aria-label={t(label)}
                className={tabClass(active)}
              >
                <Icon className={cn("size-6 transition", active && "scale-110")} strokeWidth={active ? 2.4 : 1.8} />
                <span className="max-w-full truncate tracking-tight">{t(shortLabel ?? label)}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={open}
            data-active={moreActive}
            className={tabClass(moreActive)}
          >
            <Ellipsis
              className={cn("size-6 transition", moreActive && "scale-110")}
              strokeWidth={moreActive ? 2.4 : 1.8}
            />
            <span className="max-w-full truncate tracking-tight">{t("nav.more")}</span>
          </button>
        </li>
      </ul>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("nav.more")}>
        <ul className="grid grid-cols-3 gap-2">
          {more.map(({ path, label, icon: Icon }) => {
            const active = isActive(pathname, locale, path);
            return (
              <li key={path}>
                <Link
                  href={localePath(locale, path)}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex h-22 flex-col items-center justify-center gap-2 rounded-2xl px-2 text-center text-sm font-medium transition",
                    active ? "bg-white/10 text-court-400" : "bg-white/[0.04] text-white/75 hover:bg-white/10",
                  )}
                >
                  <Icon className="size-6" strokeWidth={active ? 2.4 : 1.8} />
                  <span className="max-w-full truncate">{t(label)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Dialog>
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

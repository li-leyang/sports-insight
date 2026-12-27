import Link from "next/link";
import { cn } from "@/lib/cn";

/** A page's views as pill tabs (Rankings: teams and players; Records: players and teams). Links, so each view has its own address. */
export function ViewTabs({
  label,
  tabs,
}: {
  label: string;
  tabs: { href: string; label: string; current: boolean }[];
}) {
  return (
    <nav
      aria-label={label}
      className="flex w-fit max-w-full scroll-fade-x [scrollbar-width:none] gap-1 overflow-x-auto rounded-full bg-white/[0.06] p-1"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          scroll={false}
          aria-current={tab.current ? "page" : undefined}
          className={cn(
            "shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition sm:px-5",
            tab.current ? "bg-white text-ink-950" : "text-white/65 hover:text-white",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

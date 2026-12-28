import {
  ArrowLeftRight,
  BadgeDollarSign,
  BookOpen,
  Medal,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  Flame,
  House,
  Plane,
  Search,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import type { MessageKey } from "@/i18n/translator";

export interface NavItem {
  path: string;
  label: MessageKey;
  /** Shorter label for the phone tab bar. */
  shortLabel?: MessageKey;
  icon: LucideIcon;
  /** Sidebar only: the phone tab bar has no room; phones reach it from Today and team pages. */
  sidebarOnly?: boolean;
}

export const navItems: NavItem[] = [
  { path: "/", label: "nav.today", icon: House },
  { path: "/calendar", label: "nav.calendar", icon: CalendarDays },
  { path: "/explore", label: "nav.explore", shortLabel: "nav.exploreShort", icon: Search },
  { path: "/rankings", label: "nav.rankings", shortLabel: "nav.rankingsShort", icon: ChartNoAxesColumnIncreasing },
  { path: "/records", label: "nav.records", icon: Medal },
  {
    path: "/transactions",
    label: "nav.transactions",
    icon: ArrowLeftRight,
    sidebarOnly: true,
  },
  { path: "/salaries", label: "nav.salaries", icon: BadgeDollarSign, sidebarOnly: true },
  // Phones reach it from the flame button in the top bar.
  { path: "/trending", label: "nav.trending", icon: Flame, sidebarOnly: true },
  { path: "/trips", label: "nav.trips", icon: Plane },
  { path: "/glossary", label: "nav.glossary", shortLabel: "nav.glossaryShort", icon: BookOpen },
  { path: "/social", label: "nav.social", icon: Sparkles },
];

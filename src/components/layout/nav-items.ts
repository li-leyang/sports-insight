import {
  ArrowLeftRight,
  BadgeDollarSign,
  BookOpen,
  Medal,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  Flame,
  House,
  Mic,
  MicVocal,
  NotebookPen,
  Plane,
  Rocket,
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
  /** Has a tab of its own in the phone tab bar; the rest are under its More tab. */
  tab?: boolean;
}

export const navItems: NavItem[] = [
  { path: "/", label: "nav.today", icon: House, tab: true },
  { path: "/calendar", label: "nav.calendar", icon: CalendarDays, tab: true },
  { path: "/prep", label: "nav.prep", shortLabel: "nav.prepShort", icon: Mic, tab: true },
  { path: "/postgame", label: "nav.postgame", shortLabel: "nav.postgameShort", icon: MicVocal, tab: true },
  { path: "/explore", label: "nav.explore", shortLabel: "nav.exploreShort", icon: Search },
  {
    path: "/rankings",
    label: "nav.rankings",
    shortLabel: "nav.rankingsShort",
    icon: ChartNoAxesColumnIncreasing,
  },
  { path: "/records", label: "nav.records", icon: Medal },
  { path: "/transactions", label: "nav.transactions", icon: ArrowLeftRight },
  { path: "/salaries", label: "nav.salaries", icon: BadgeDollarSign },
  { path: "/trending", label: "nav.trending", icon: Flame },
  { path: "/trips", label: "nav.trips", icon: Plane },
  { path: "/notes", label: "nav.notes", icon: NotebookPen },
  { path: "/glossary", label: "nav.glossary", shortLabel: "nav.glossaryShort", icon: BookOpen },
  { path: "/social", label: "nav.social", icon: Sparkles },
  { path: "/roadmap", label: "nav.roadmap", icon: Rocket },
];

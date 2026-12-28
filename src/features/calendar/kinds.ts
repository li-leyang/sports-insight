import { CalendarHeart, CalendarRange, Flag, Mic, PartyPopper, Plane, Trophy, type LucideIcon } from "lucide-react";
import type { HolidayRegion } from "./holidays";
import type { CalendarKind } from "./model";

/** Visual identity of each calendar item type. Colors are Tailwind theme tokens. */
export const kindStyle: Record<CalendarKind, { icon: LucideIcon; dot: string; chip: string }> = {
  game: { icon: Trophy, dot: "bg-court-400", chip: "bg-court-400/15 text-court-300" },
  teamGame: { icon: CalendarRange, dot: "bg-white/60", chip: "bg-white/[0.07] text-white/80" },
  travel: { icon: Plane, dot: "bg-sky-400", chip: "bg-sky-400/15 text-sky-400" },
  interview: { icon: Mic, dot: "bg-violet-400", chip: "bg-violet-400/15 text-violet-400" },
  key: { icon: Flag, dot: "bg-gold-400", chip: "bg-gold-400/15 text-gold-400" },
  personal: { icon: CalendarHeart, dot: "bg-mint-400", chip: "bg-mint-400/15 text-mint-400" },
  season: { icon: Flag, dot: "bg-gold-400", chip: "bg-gold-400/15 text-gold-400" },
  holiday: { icon: PartyPopper, dot: "bg-rose-400", chip: "bg-rose-400/15 text-rose-300" },
};

/** Holidays are colored by country: red for China, blue for the US. */
export const holidayStyle: Record<HolidayRegion, { dot: string; chip: string }> = {
  cn: { dot: "bg-rose-400", chip: "bg-rose-400/15 text-rose-300" },
  us: { dot: "bg-indigo-400", chip: "bg-indigo-400/15 text-indigo-300" },
};

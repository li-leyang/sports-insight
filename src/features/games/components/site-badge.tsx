import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import type { GameSite } from "../time";

const styles: Record<GameSite, string> = {
  home: "bg-mint-400/15 text-mint-400",
  away: "bg-sky-400/15 text-sky-400",
  neutral: "bg-gold-400/15 text-gold-400",
};

/** "Home", "Away" or "Neutral site" pill. */
export function SiteBadge({ site, t, className }: { site: GameSite; t: Translate; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[0.6875rem] leading-4 font-semibold",
        styles[site],
        className,
      )}
    >
      {t(`games.${site}`)}
    </span>
  );
}

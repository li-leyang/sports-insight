import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { type PlayoffHistory, type PlayoffStage, sharedConference } from "../history";

const VISIBLE_YEARS = 12;

const stageStyle: Record<PlayoffStage, { dot: string; chip: string }> = {
  champion: { dot: "bg-gold-400", chip: "bg-gold-400/15 text-gold-400 font-bold" },
  finals: { dot: "bg-court-400", chip: "bg-court-400/15 text-court-300 font-semibold" },
  confFinals: { dot: "bg-violet-400", chip: "bg-violet-400/12 text-violet-400" },
  confSemis: { dot: "bg-sky-400", chip: "bg-sky-400/12 text-sky-400" },
  firstRound: { dot: "bg-mint-400", chip: "bg-mint-400/10 text-mint-400" },
  playIn: { dot: "bg-white/40", chip: "bg-white/[0.06] text-white/60" },
};

/**
 * Franchise playoff record: headline totals, then each round with the seasons that ended there.
 * Years are season end years (2024 = the 2023-24 season), as the NBA names its champions.
 */
export function PlayoffHistoryView({ history, t }: { history: PlayoffHistory; t: Translate }) {
  if (history.stages.length === 0) return <p className="text-white/55">{t("history.none")}</p>;
  const totals: [string, number][] = [
    [t("history.titles"), history.titles],
    [t(`history.conferenceTitles.${history.conferenceTitlesIn ?? "any"}`), history.conferenceTitles],
    [t("history.appearances"), history.playoffAppearances],
  ];

  return (
    <div className="grid gap-5">
      <dl className="grid grid-cols-3 gap-3">
        {totals.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse rounded-3xl bg-white/[0.05] p-4 text-center">
            <dt className="mt-1 text-sm text-white/55">{label}</dt>
            <dd className="text-3xl font-bold tabular sm:text-4xl">{value}</dd>
          </div>
        ))}
      </dl>

      <ul className="grid gap-4">
        {history.stages.map(({ stage, seasons }) => {
          const shared = sharedConference(seasons);
          const label =
            stage === "champion" || stage === "firstRound" || stage === "playIn"
              ? t(`history.stages.${stage}`)
              : t(`history.stages.${stage}.${shared ?? "any"}`);
          // When a row mixes conferences (a franchise that switched), tag each year instead.
          const tagYears = !shared && stage !== "champion" && stage !== "firstRound" && stage !== "playIn";
          const collapsible = seasons.length > VISIBLE_YEARS;
          return (
            <li key={stage} className="group grid gap-2">
              <div className="flex items-center gap-2">
                <span className={cn("size-2 shrink-0 rounded-full", stageStyle[stage].dot)} />
                <span className="font-semibold">{label}</span>
                <span className="text-sm text-white/45 tabular">{seasons.length}</span>
              </div>
              <ul className="flex flex-wrap gap-1.5 pl-4">
                {seasons.map((s, i) => (
                  <li
                    key={s.season}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-sm tabular",
                      stageStyle[stage].chip,
                      collapsible && i >= VISIBLE_YEARS && "hidden group-has-[:checked]:block",
                    )}
                  >
                    {s.season}
                    {tagYears && s.conference && (
                      <span className="ml-1 text-xs opacity-70">{t(`history.conferenceTag.${s.conference}`)}</span>
                    )}
                  </li>
                ))}
                {collapsible && (
                  <li className="group-has-[:checked]:hidden">
                    <label className="block cursor-pointer rounded-full bg-white/[0.06] px-2.5 py-1 text-sm font-semibold text-white/70 select-none hover:bg-white/10 hover:text-white">
                      <input type="checkbox" className="sr-only" />
                      {t("history.showAll", { n: seasons.length })}
                    </label>
                  </li>
                )}
              </ul>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-white/40">{t("history.source")}</p>
    </div>
  );
}

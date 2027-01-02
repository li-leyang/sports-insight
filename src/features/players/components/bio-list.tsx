import type { Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translator";
import { draftText } from "@/i18n/names";
import { formatDay, formatHeight, formatWeight } from "@/lib/format";
import type { PlayerDetail } from "@/lib/nba/types";

/** `joined`: when and how he joined his team, e.g. "2023年7月 自由球员签约加盟". */
export function BioList({
  player,
  joined,
  locale,
  t,
}: {
  player: PlayerDetail;
  joined?: string;
  locale: Locale;
  t: Translate;
}) {
  const experience =
    player.experienceYears === 0
      ? t("player.rookie")
      : player.experienceYears
        ? t("player.seasons", { n: player.experienceYears })
        : undefined;
  // A third `true`: the row takes the whole width (a sentence, not a value).
  const rows: [string, string | number | undefined, boolean?][] = [
    // ESPN's age for a player who has died is their age at death, so show the date instead.
    [t("player.age"), player.deathDate ? undefined : player.age],
    [
      t("player.birthDate"),
      player.birthDate && formatDay(player.birthDate, locale, { weekday: undefined, year: "numeric" }),
    ],
    [
      t("player.died"),
      player.deathDate && formatDay(player.deathDate, locale, { weekday: undefined, year: "numeric" }),
    ],
    [t("player.height"), player.height && formatHeight(player.height, locale)],
    [t("player.weight"), player.weight && formatWeight(player.weight, locale)],
    [t("player.birthPlace"), player.birthPlace],
    [t("player.college"), player.college],
    [t("player.draft"), player.draft && draftText(player.draft, locale)],
    [t("player.experience"), experience],
    [t("player.path.joined"), joined, true],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
      {rows
        .filter(([, v]) => v !== undefined && v !== "")
        .map(([label, value, wide]) => (
          <div key={label} className={wide ? "col-span-2 min-w-0" : "min-w-0"}>
            <dt className="text-xs text-white/45">{label}</dt>
            <dd className="mt-0.5 font-medium">{value}</dd>
          </div>
        ))}
    </dl>
  );
}

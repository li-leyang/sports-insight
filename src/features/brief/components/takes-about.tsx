import { getLocale, getT } from "@/i18n/server";
import { commentators, updatedTimes } from "../api";
import { CommentatorsCard } from "./commentators-card";

/**
 * What the commentators said about a player or a team in the last two weeks, for their pages; nothing when they
 * said nothing.
 */
export async function TakesAbout({ player, team }: { player?: string; team?: string }) {
  const [t, locale, times] = await Promise.all([getT(), getLocale(), updatedTimes()]);
  const view = await commentators(locale, { days: 14, people: 4, perPerson: 3, player, team });
  if (!view.groups.length) return null;
  return (
    <CommentatorsCard
      id="takes"
      title={t("brief.takesAbout")}
      view={view}
      updatedAt={times.takesStamp}
      locale={locale}
      t={t}
      more={false}
    />
  );
}

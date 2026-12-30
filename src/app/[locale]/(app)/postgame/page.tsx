import { CalendarPlus, DatabaseZap, MicVocal, PlugZap } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  LiveGameCard,
  PostgameTabHeader,
  PostgameTabSkeleton,
  SectionTitle,
  UpcomingRow,
} from "@/features/postgame/components/postgame-tab";
import { TabRefresh } from "@/features/postgame/components/tab-refresh";
import { getPostgameTab } from "@/features/postgame/tab";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("postgameTab.title") };
}

/**
 * The Post-game tab: the games she covers that are on (from tip-off until the interview is done), each opening
 * its workspace, and her next ones, shown with their tip-off until they start. Finished interviews are under
 * Archive.
 */
export default async function PostgameTabPage() {
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  return (
    <div>
      <PostgameTabHeader view="now" locale={locale} t={t} />
      <TabRefresh />
      <Suspense fallback={<PostgameTabSkeleton />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const [tab, timeZone, locale, t] = await Promise.all([getPostgameTab(), getTimeZone(), getLocale(), getT()]);
  if (tab === undefined) {
    return (
      <Card>
        <EmptyState icon={<PlugZap />} title={t("auth.notConfigured")} body={t("auth.notConfiguredBody")} />
      </Card>
    );
  }
  if (tab === "not_ready") {
    return (
      <Card>
        <EmptyState icon={<DatabaseZap />} title={t("postgame.notReadyTitle")} body={t("postgame.notReadyBody")} />
      </Card>
    );
  }
  const toCalendar = (
    <ButtonLink href={localePath(locale, "/calendar")} variant="secondary">
      <CalendarPlus className="size-4" />
      {t("postgameTab.toCalendar")}
    </ButtonLink>
  );
  if (!tab.live.length && !tab.upcoming.length) {
    return (
      <Card>
        <EmptyState
          icon={<MicVocal />}
          title={t("postgameTab.emptyTitle")}
          body={t("postgameTab.emptyBody")}
          action={toCalendar}
        />
      </Card>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-6">
      <section aria-labelledby="postgame-live">
        <SectionTitle>
          <span id="postgame-live">{t("postgameTab.live")}</span>
        </SectionTitle>
        {tab.live.length ? (
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {tab.live.map((item) => (
              <LiveGameCard key={item.game.id} item={item} locale={locale} t={t} />
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl bg-white/[0.03] px-4 py-4 text-base text-white/60">{t("postgameTab.noneLive")}</p>
        )}
      </section>
      <section aria-labelledby="postgame-upcoming">
        <SectionTitle>
          <span id="postgame-upcoming">{t("postgameTab.upcoming")}</span>
        </SectionTitle>
        {tab.upcoming.length ? (
          <>
            <ul className="grid grid-cols-1 gap-2">
              {tab.upcoming.map((item) => (
                <UpcomingRow key={item.game.id} item={item} timeZone={timeZone} locale={locale} />
              ))}
            </ul>
            <p className="mt-2 px-1 text-sm text-white/50">{t("postgameTab.upcomingHint")}</p>
          </>
        ) : (
          <div className="grid justify-items-start gap-3 rounded-2xl bg-white/[0.03] px-4 py-4">
            <p className="text-base text-white/60">{t("postgameTab.noneUpcoming")}</p>
            {toCalendar}
          </div>
        )}
      </section>
    </div>
  );
}

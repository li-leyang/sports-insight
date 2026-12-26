import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireUser } from "@/features/auth/components/require-user";
import { getCalendar } from "@/features/calendar/api";
import { CalendarView } from "@/features/calendar/components/calendar-view";
import { dayIn, monthRange } from "@/features/calendar/model";
import { getProfile } from "@/features/profile/api";
import { MyTeamsPicker } from "@/features/profile/components/my-teams-picker";
import { getT } from "@/i18n/server";
import { getTeams } from "@/lib/espn/client";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("calendar.title") };
}

export default async function CalendarPage({ searchParams }: PageProps<"/[locale]/calendar">) {
  const t = await getT();
  return (
    <>
      <PageHeader title={t("calendar.title")} />
      <Suspense fallback={<Skeleton className="h-[560px]" />}>
        <RequireUser>{(user) => <CalendarContent userId={user.id} searchParams={searchParams} />}</RequireUser>
      </Suspense>
    </>
  );
}

async function CalendarContent({
  userId,
  searchParams,
}: {
  userId: string;
  searchParams: PageProps<"/[locale]/calendar">["searchParams"];
}) {
  const [{ month: monthParam }, profile, teams, tz] = await Promise.all([
    searchParams,
    getProfile(userId),
    getTeams(),
    getTimeZone(),
  ]);
  const today = dayIn(new Date().toISOString(), tz);
  const month = typeof monthParam === "string" && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : today.slice(0, 7);
  const { from, to } = monthRange(month);
  const items = await getCalendar(profile.myTeamIds, from, to);
  return (
    <div className="grid gap-4">
      <div className="flex justify-end">
        <MyTeamsPicker teams={teams} selected={profile.myTeamIds} />
      </div>
      <CalendarView key={month} items={items} month={month} today={today} />
    </div>
  );
}

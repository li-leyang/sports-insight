import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireUser } from "@/features/auth/components/require-user";
import { dayIn } from "@/features/calendar/model";
import { NotesBrowser } from "@/features/player-notes/components/notes-browser";
import { notePlayers } from "@/features/player-notes/players";
import { readAllNotes } from "@/features/player-notes/store";
import { getLocale, getT } from "@/i18n/server";
import { getTimeZone } from "@/lib/time-zone";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("playerNotes.pageTitle") };
}

/** Every note she keeps on players, searchable, to read and change before an interview. Hers alone. */
export default async function NotesPage() {
  const t = await getT();
  return (
    <>
      <PageHeader title={t("playerNotes.pageTitle")} subtitle={t("playerNotes.pageSubtitle")} />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <RequireUser>{() => <NotesContent />}</RequireUser>
      </Suspense>
    </>
  );
}

async function NotesContent() {
  const [read, locale, tz, t] = await Promise.all([readAllNotes(), getLocale(), getTimeZone(), getT()]);
  if (read.failed)
    return (
      <Card>
        <p className="text-sm text-white/55">{t("playerNotes.loadFailed")}</p>
      </Card>
    );
  const notes = read.data ?? [];
  const players = await notePlayers(
    notes.map((n) => n.playerId),
    locale,
  );
  return (
    <NotesBrowser notes={notes} players={Object.fromEntries(players)} today={dayIn(new Date().toISOString(), tz)} />
  );
}

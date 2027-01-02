"use client";

import { CalendarX2, Check, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import type { Locale } from "@/i18n/config";
import { cityName, teamName } from "@/i18n/names";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/format";
import type { Conflict, Party, Resolution } from "../conflicts";
import { driveHours, travelLabel } from "./travel-label";
import { listFormat } from "@/lib/intl";

/** What a party in a clash is called: "Celtics @ Knicks", an event's title, "SFO → PHX", a trip's name. */
export function partyLabel(party: Party, locale: Locale, t: Translate): string {
  switch (party.kind) {
    case "game":
      return `${teamName(party.game.away.team, locale, true)} @ ${teamName(party.game.home.team, locale, true)}`;
    case "event":
      return party.event.title;
    case "flight":
      return `${party.flight.fromAirport ?? "?"} → ${party.flight.toAirport ?? "?"}`;
    case "trip":
      return party.trip.name;
    case "travel":
      return travelLabel(party.travel, locale, t);
  }
}

/** One sentence on why it clashes, in her words. */
export function conflictReason(conflict: Conflict, locale: Locale, t: Translate): string {
  const label = (p: Party) => partyLabel(p, locale, t);
  const list = (parties: Party[]) =>
    listFormat(locale === "zh" ? "zh-CN" : "en-US", { type: "conjunction" }).format(parties.map(label));
  const [a, b] = conflict.parties;
  switch (conflict.kind) {
    case "twoCities":
      return t("calendar.conflicts.why.twoCities", { items: list(conflict.parties) });
    case "backToBack": {
      const city = (p: Party) => cityName(p.kind === "game" ? (p.place?.city ?? "") : "", locale);
      const vars = { a: label(a), b: label(b), from: city(a), to: city(b) };
      const drive = conflict.drive;
      // A drive of more than a day's work: it takes a flight.
      return drive && drive.minutes <= 8 * 60
        ? t("calendar.conflicts.why.backToBack", { ...vars, hours: driveHours(drive.minutes, locale) })
        : t("calendar.conflicts.why.backToBackFly", { ...vars, km: Math.round((drive?.km ?? 0) / 10) * 10 });
    }
    case "tripCities": {
      const trip = conflict.parties.find((p) => p.kind === "trip")!;
      const outside = conflict.parties.filter((p) => conflict.outside?.includes(p.id));
      const other = outside[0]?.kind === "game" ? outside[0].place?.city : undefined;
      return t("calendar.conflicts.why.tripCities", {
        trip: label(trip),
        city: cityName(conflict.tripCity ?? "", locale),
        items: list(outside),
        other: cityName(other ?? "", locale),
      });
    }
    case "sameTime":
      return t("calendar.conflicts.why.sameTime", { a: label(a), b: label(b) });
    case "travelDay": {
      const travel = conflict.parties.find((p) => p.kind === "travel" || p.kind === "flight") ?? a;
      const other = conflict.parties.find((p) => p !== travel) ?? b;
      return t("calendar.conflicts.why.travelDay", {
        a: label(travel),
        b: label(other),
        day: formatDay(conflict.days[0], locale),
      });
    }
  }
}

/** A resolution's button text. */
function resolutionLabel(r: Resolution, conflict: Conflict, locale: Locale, t: Translate): string {
  const party = (id: string) => conflict.parties.find((p) => p.id === id);
  const named = (id: string) => {
    const p = party(id);
    return p ? partyLabel(p, locale, t) : "";
  };
  switch (r.kind) {
    case "removeGame":
      return t("calendar.conflicts.resolve.removeGame", { game: named(`game:${r.gameId}`) });
    case "deleteEvent":
      return t("calendar.conflicts.resolve.deleteEvent", { event: named(`event:${r.eventId}`) });
    case "editEvent":
      return t("calendar.conflicts.resolve.editEvent", { event: named(`event:${r.eventId}`) });
    case "moveTravel":
      return t("calendar.conflicts.resolve.moveTravel", { day: formatDay(r.day, locale) });
    case "setTripDates": {
      const trip = conflict.parties.find((p) => p.kind === "trip");
      const shortensEnd = trip?.kind === "trip" && r.startsOn === trip.trip.startsOn;
      return shortensEnd
        ? t("calendar.conflicts.resolve.endTrip", { day: formatDay(r.endsOn, locale) })
        : t("calendar.conflicts.resolve.startTrip", { day: formatDay(r.startsOn, locale) });
    }
    case "splitTrip":
      return t("calendar.conflicts.resolve.splitTrip", {
        city: cityName(r.city, locale),
        day: formatDay(r.travelDay, locale),
      });
    case "keep":
      return t("calendar.conflicts.resolve.keep");
  }
}

/**
 * A clash, what it is and why, with the ways out of it as buttons. Hard clashes (she can't be in both places)
 * are red, soft ones (worth a look) amber; a kept one is quiet, with Undo. `onResolve` left out shows no buttons
 * (a form's preview, where saving is the choice).
 */
export function ConflictCard({
  conflict,
  onResolve,
  onUndo,
  pending = false,
  className,
}: {
  conflict: Conflict;
  onResolve?: (resolution: Resolution, conflict: Conflict) => void;
  onUndo?: (conflict: Conflict) => void;
  pending?: boolean;
  className?: string;
}) {
  const { locale, t } = useI18n();
  const hard = conflict.severity === "hard";
  const title = t(`calendar.conflicts.kinds.${conflict.kind}`);
  return (
    <section
      aria-label={title}
      data-conflict={conflict.kept ? "kept" : conflict.severity}
      data-conflict-kind={conflict.kind}
      className={cn(
        "grid gap-2.5 rounded-2xl p-3 ring-1 ring-inset",
        conflict.kept
          ? "bg-white/[0.03] ring-white/10"
          : hard
            ? "bg-rose-500/10 ring-rose-400/40"
            : "bg-gold-400/10 ring-gold-400/40",
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full",
            conflict.kept ? "bg-white/10 text-white/60" : hard ? "bg-rose-500 text-snow" : "bg-gold-400 text-night",
          )}
        >
          {conflict.kept ? <Check aria-hidden className="size-4" /> : <CalendarX2 aria-hidden className="size-4" />}
        </span>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <h3 className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold">
            {title}
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] leading-none font-semibold",
                conflict.kept
                  ? "bg-white/10 text-white/60"
                  : hard
                    ? "bg-rose-500/15 text-rose-300"
                    : "bg-gold-400/15 text-gold-400",
              )}
            >
              {conflict.kept ? t("calendar.conflicts.kept") : t(`calendar.conflicts.severity.${conflict.severity}`)}
            </span>
          </h3>
          <p className={cn("text-sm", conflict.kept ? "text-white/50" : "text-white/75")}>
            {conflictReason(conflict, locale, t)}
          </p>
        </div>
      </div>
      {conflict.kept
        ? onUndo && (
            <div className="flex flex-wrap items-center gap-2 pl-9.5">
              <span className="text-sm text-white/45">{t("calendar.conflicts.keptBody")}</span>
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => onUndo(conflict)}>
                <Undo2 aria-hidden className="size-4" /> {t("calendar.conflicts.undo")}
              </Button>
            </div>
          )
        : onResolve && (
            <div className="flex flex-wrap gap-2 pl-9.5">
              {conflict.resolutions.map((r, i) => (
                <Button
                  key={i}
                  size="sm"
                  variant={r.kind === "keep" ? "ghost" : "secondary"}
                  disabled={pending}
                  data-resolution={r.kind}
                  onClick={() => onResolve(r, conflict)}
                  className="h-auto min-h-9 py-1.5 text-left whitespace-normal"
                >
                  {resolutionLabel(r, conflict, locale, t)}
                </Button>
              ))}
            </div>
          )}
    </section>
  );
}

"use client";

import { CalendarRange, Check } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/client";
import { intlLocale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { cn } from "@/lib/cn";
import type { Team } from "@/lib/nba/types";

/**
 * Which teams' whole schedules the calendar shows: a button with the teams picked so far, opening a sheet of
 * all 30 to turn on and off. None by default.
 */
export function TeamSchedulePicker({
  teams,
  followed,
  onToggle,
  onClear,
}: {
  teams: Team[];
  followed: string[];
  onToggle: (teamId: string) => void;
  onClear: () => void;
}) {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const sorted = [...teams].sort((a, b) => teamName(a, locale).localeCompare(teamName(b, locale), intlLocale[locale]));
  const picked = sorted.filter((team) => followed.includes(team.id));
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "flex h-9 items-center gap-2 rounded-full px-3 text-sm font-medium transition select-none focus-visible:ring-2 focus-visible:ring-court-400 focus-visible:outline-none",
          picked.length ? "bg-white/[0.09] text-white" : "bg-white/[0.05] text-white/55 hover:text-white",
        )}
      >
        <CalendarRange className="size-4 shrink-0" />
        {t("calendar.teamSchedules")}
        {picked.length > 0 && (
          <span className="flex -space-x-1.5">
            {picked.slice(0, 4).map((team) => (
              <Image key={team.id} src={team.logo} alt="" width={20} height={20} className="size-5" />
            ))}
            {picked.length > 4 && (
              <span className="grid size-5 place-items-center rounded-full bg-white/15 text-[10px] font-semibold tabular">
                +{picked.length - 4}
              </span>
            )}
          </span>
        )}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("calendar.pickTeamSchedules")}>
        <p className="mb-4 text-sm text-white/55">{t("calendar.pickTeamSchedulesBody")}</p>
        <fieldset className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          <legend className="sr-only">{t("calendar.teamSchedules")}</legend>
          {sorted.map((team) => {
            const on = followed.includes(team.id);
            return (
              <label
                key={team.id}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-2 rounded-2xl px-2.5 py-2 text-sm transition select-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-court-400",
                  on
                    ? "bg-white/[0.12] font-semibold text-white"
                    : "bg-white/[0.04] text-white/70 hover:bg-white/[0.08]",
                )}
              >
                <input type="checkbox" className="sr-only" checked={on} onChange={() => onToggle(team.id)} />
                <Image src={team.logo} alt="" width={24} height={24} className="size-6 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{teamName(team, locale, true)}</span>
                <Check aria-hidden className={cn("size-4 shrink-0 text-court-300", !on && "invisible")} />
              </label>
            );
          })}
        </fieldset>
        <div className="mt-5 flex justify-end gap-2">
          {picked.length > 0 && (
            <Button variant="secondary" onClick={onClear}>
              {t("calendar.clearTeamSchedules")}
            </Button>
          )}
          <Button onClick={() => setOpen(false)}>{t("common.done")}</Button>
        </div>
      </Dialog>
    </>
  );
}

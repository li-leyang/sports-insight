"use client";

import { Check, Users } from "lucide-react";
import Image from "next/image";
import { useOptimistic, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/client";
import { teamName } from "@/i18n/names";
import { cn } from "@/lib/cn";
import type { Team } from "@/lib/nba/types";
import { toggleMyTeam } from "../actions";

export function MyTeamsPicker({ teams, selected, label }: { teams: Team[]; selected: string[]; label?: string }) {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [optimistic, toggle] = useOptimistic(selected, (current: string[], id: string) =>
    current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
  );
  const [, startTransition] = useTransition();

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Users className="size-4" /> {label ?? t("settings.myTeams")}
        {optimistic.length > 0 && (
          <span className="rounded-full bg-court-500 px-2 text-xs text-ink-950">{optimistic.length}</span>
        )}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("settings.myTeams")}>
        <p className="mb-4 text-white/60">{t("settings.myTeamsBody")}</p>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {teams.map((team) => {
            const on = optimistic.includes(team.id);
            return (
              <li key={team.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    startTransition(async () => {
                      toggle(team.id);
                      await toggleMyTeam(team.id);
                    })
                  }
                  className={cn(
                    "relative flex w-full flex-col items-center gap-1.5 rounded-2xl border p-3 text-xs font-medium transition",
                    on ? "border-court-400 bg-court-400/10" : "border-white/8 hover:bg-white/5",
                  )}
                >
                  {on && (
                    <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-court-500 text-ink-950">
                      <Check className="size-3.5" strokeWidth={3} />
                    </span>
                  )}
                  <Image src={team.logo} alt="" width={40} height={40} unoptimized />
                  <span className="w-full truncate text-center">{teamName(team, locale, true)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <Button size="lg" className="mt-6 w-full" onClick={() => setOpen(false)}>
          {t("common.save")}
        </Button>
      </Dialog>
    </>
  );
}

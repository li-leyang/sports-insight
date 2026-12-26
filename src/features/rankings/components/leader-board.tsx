import Image from "next/image";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import type { Locale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { cn } from "@/lib/cn";
import type { LeaderRow } from "@/lib/nba/types";

/** One stat's top players: rank, headshot, name, team and value. The leader is emphasized. */
export function LeaderBoard({
  title,
  leaders,
  names,
  locale,
}: {
  title: string;
  leaders: LeaderRow[];
  /** Display name per player id, already localized. */
  names: Record<string, string>;
  locale: Locale;
}) {
  return (
    <Card className="p-4 sm:p-5">
      <h3 className="mb-3 text-sm font-semibold tracking-wide text-white/60 uppercase">{title}</h3>
      <ol className="grid gap-0.5">
        {leaders.map((row, i) => (
          <li key={row.player.id}>
            <Link
              href={localePath(locale, `/players/${row.player.id}`)}
              className="flex items-center gap-3 rounded-xl px-1.5 py-1.5 transition hover:bg-white/6"
            >
              <span className="w-5 text-right text-xs text-white/40 tabular-nums">{row.rank}</span>
              <span
                className={cn(
                  "relative shrink-0 overflow-hidden rounded-full bg-white/8",
                  i === 0 ? "size-11" : "size-8",
                )}
              >
                {row.player.headshot && (
                  <Image src={row.player.headshot} alt="" fill sizes="44px" className="object-cover object-top" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate", i === 0 ? "font-semibold" : "font-medium")}>
                  {names[row.player.id] ?? row.player.name}
                </span>
                {row.team && (
                  <span className="block text-xs text-white/45">
                    {teamName(
                      { id: row.team.id, name: row.team.abbreviation, shortName: row.team.abbreviation },
                      locale,
                      true,
                    )}
                  </span>
                )}
              </span>
              <span className={cn("tabular-nums", i === 0 ? "text-xl font-bold text-gold-400" : "font-semibold")}>
                {row.displayValue}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  );
}

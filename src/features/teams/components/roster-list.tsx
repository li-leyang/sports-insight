import Image from "next/image";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { injuryStatusName, positionName } from "@/i18n/names";
import { playerName } from "@/i18n/player-names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { formatMoney } from "@/lib/format";
import type { PlayerSummary } from "@/lib/nba/types";

export function RosterList({ players, locale, t }: { players: PlayerSummary[]; locale: Locale; t: Translate }) {
  const sorted = [...players].sort((a, b) => (b.contract?.salary ?? 0) - (a.contract?.salary ?? 0));
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {sorted.map((p) => (
        <li key={p.id}>
          <Link
            href={localePath(locale, `/players/${p.id}`)}
            className="flex items-center gap-3 rounded-2xl p-2 transition hover:bg-white/6"
          >
            <span className="relative size-14 shrink-0 overflow-hidden rounded-full bg-white/8">
              {p.headshot && <Image src={p.headshot} alt="" fill sizes="56px" className="object-cover object-top" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {playerName(p, locale)}
                {p.injuryStatus && (
                  <span className="ml-2 rounded-full bg-rose-400/15 px-2 py-0.5 align-middle text-xs font-medium text-rose-400">
                    {injuryStatusName(p.injuryStatus, locale)}
                  </span>
                )}
              </span>
              <span className="block truncate text-sm text-white/50">
                {[p.jersey && `#${p.jersey}`, p.position && positionName(p.position, locale)]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            {p.contract && (
              <span className="shrink-0 text-right">
                <span className="block font-semibold tabular">{formatMoney(p.contract.salary, locale)}</span>
                <span className="block text-xs text-white/40">
                  {t("player.yearsLeft")}: {p.contract.yearsRemaining}
                </span>
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

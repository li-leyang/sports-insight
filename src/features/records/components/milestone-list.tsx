"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { useI18n } from "@/i18n/client";
import { intlLocale } from "@/i18n/config";
import { cn } from "@/lib/cn";
import { collator } from "@/lib/intl";

/** One milestone row, ready to show: everything localized on the server. */
export interface MilestoneRow {
  /** The player's id (or name, without one), for the filter. */
  player: string;
  playerName: string;
  /** The English name, so a Chinese page finds 库里 by "curry" too. */
  playerEn: string;
  photo?: string;
  text: string;
  total: string;
  /** Where it happened: "12月25日 vs 湖人". */
  game?: { date: string; atVs: string; opponent: string; logo?: string; href: string };
}

const SHOWN = 8;

/**
 * A card's milestones with a player filter (when more than one player is in it), the first few shown and
 * the rest behind "show all".
 */
export function MilestoneList({ rows, empty }: { rows: MilestoneRow[]; empty: string }) {
  const { t, locale } = useI18n();
  const [player, setPlayer] = useState("");
  const [all, setAll] = useState(false);
  // By pinyin in Chinese.
  const byName = collator(intlLocale[locale]);
  const players: ComboboxOption[] = [
    ...new Map(
      rows.map((r) => [r.player, { value: r.player, label: r.playerName, keywords: r.playerEn, image: r.photo ?? "" }]),
    ).values(),
  ].sort((a, b) => byName.compare(a.label, b.label));
  const shown = player ? rows.filter((r) => r.player === player) : rows;
  if (rows.length === 0) return <p className="text-white/50">{empty}</p>;
  return (
    <div className="grid gap-3">
      {players.length > 1 && (
        <Combobox
          options={players}
          value={player}
          onChange={(value) => {
            setPlayer(value);
            setAll(false);
          }}
          label={t("records.filterPlayer")}
          placeholder={t("records.allPlayers", { n: players.length })}
          noMatches={t("records.noPlayerMatch")}
        />
      )}
      <ul className="divide-y divide-white/5">
        {shown.slice(0, all ? undefined : SHOWN).map((r, i) => (
          <li key={i} className="flex items-center gap-3 py-2">
            <span className="relative size-8 shrink-0 overflow-hidden rounded-full bg-white/8">
              {r.photo && <Image src={r.photo} alt="" fill sizes="32px" className="object-cover object-top" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="leading-snug">{r.text}</p>
              {r.game && (
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-white/45">
                  <span className="tabular">{r.game.date}</span>
                  <span aria-hidden>·</span>
                  <span>{r.game.atVs}</span>
                  <Link href={r.game.href} className="inline-flex min-w-0 items-center gap-1 hover:text-court-300">
                    {r.game.logo && <Image src={r.game.logo} alt="" width={14} height={14} className="shrink-0" />}
                    <span className="truncate">{r.game.opponent}</span>
                  </Link>
                </p>
              )}
            </div>
            <span className="shrink-0 rounded-full bg-white/[0.06] px-2.5 py-1 text-xs font-semibold text-white/70 tabular">
              {r.total}
            </span>
          </li>
        ))}
      </ul>
      {!all && shown.length > SHOWN && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className={cn(
            "flex h-10 items-center justify-center rounded-full bg-white/[0.06] text-sm font-semibold text-white/70",
            "hover:bg-white/10 hover:text-white",
          )}
        >
          {t("records.showAllRows", { n: shown.length })}
        </button>
      )}
    </div>
  );
}

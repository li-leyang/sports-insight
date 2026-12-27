import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { intlLocale } from "@/i18n/config";
import { teamName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import { playerName } from "@/i18n/player-names";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import type { Team } from "@/lib/nba/types";
import { TeamLogo } from "@/features/teams/components/team-logo";
import type { TransactionItem } from "../api";
import type { Kind } from "../parse";
import type { Piece } from "../render";

const KIND_STYLES: Record<Kind, string> = {
  signing: "bg-mint-400/15 text-mint-400",
  release: "bg-rose-400/15 text-rose-400",
  trade: "bg-gold-400/15 text-gold-400",
  gLeague: "bg-sky-400/15 text-sky-400",
  staff: "bg-violet-400/15 text-violet-400",
  other: "bg-white/[0.08] text-white/65",
};

export function KindBadge({ kind, t, className }: { kind: Kind; t: Translate; className?: string }) {
  return (
    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", KIND_STYLES[kind], className)}>
      {t(`transactions.kinds.${kind}`)}
    </span>
  );
}

function Pieces({ pieces, locale }: { pieces: Piece[]; locale: Locale }) {
  const link = "font-medium text-white hover:text-court-300";
  return pieces.map((p, i) => {
    if ("text" in p) return p.text;
    if ("team" in p)
      return (
        <Link key={i} href={localePath(locale, `/teams/${p.team.id}`)} className={link}>
          {p.team.name}
        </Link>
      );
    const name = p.player.id ? playerName({ id: p.player.id, name: p.player.name }, locale) : p.player.name;
    return p.player.id ? (
      <Link key={i} href={localePath(locale, `/players/${p.player.id}`)} className={link}>
        {name}
      </Link>
    ) : (
      <span key={i} className="font-medium text-white">
        {name}
      </span>
    );
  });
}

/** "Sun, Dec 20" or "12月20日 周日"; with the year when asked. */
function dayLabel(date: string, locale: Locale, withYear: boolean): string {
  return new Intl.DateTimeFormat(intlLocale[locale], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: withYear ? "numeric" : undefined,
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/**
 * Transactions grouped by day, newest first. Each shows its team (unless it is the list's own), what kind
 * of move it is, and the note, with players and teams linked. Chinese notes keep ESPN's English as a tooltip.
 */
export function TransactionList({
  items,
  teams,
  team: listTeam,
  withYear = false,
  locale,
  t,
}: {
  items: TransactionItem[];
  teams: Map<string, Team>;
  /** One team's list: its own notes skip the team, trades filed under the other side show it. */
  team?: string;
  withYear?: boolean;
  locale: Locale;
  t: Translate;
}) {
  const days = Map.groupBy(items, (item) => item.date);
  return (
    <ol className="grid gap-5">
      {[...days].map(([date, list]) => (
        <li key={date} className="grid gap-2">
          <h3 className="text-xs font-semibold tracking-wide text-white/45 uppercase">
            <time dateTime={date}>{dayLabel(date, locale, withYear)}</time>
          </h3>
          <ul className="grid gap-2">
            {list.map((item, i) => {
              const team = item.teamId && item.teamId !== listTeam ? teams.get(item.teamId) : undefined;
              return (
                <li key={i} className="flex gap-3 rounded-2xl bg-white/[0.04] p-3">
                  {team && (
                    <Link href={localePath(locale, `/teams/${team.id}`)} className="shrink-0" aria-hidden tabIndex={-1}>
                      <TeamLogo src={team.logo} name={team.name} size={32} />
                    </Link>
                  )}
                  <div className="grid min-w-0 flex-1 gap-1">
                    {team && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Link
                          href={localePath(locale, `/teams/${team.id}`)}
                          className="text-sm font-semibold hover:text-court-300"
                        >
                          {teamName(team, locale, true)}
                        </Link>
                        <KindBadge kind={item.kind} t={t} />
                      </div>
                    )}
                    <p
                      className="text-sm leading-relaxed break-words text-white/70"
                      title={locale === "zh" ? item.note : undefined}
                    >
                      {/* Without a team line, the badge leads the note. */}
                      {!team && <KindBadge kind={item.kind} t={t} className="mr-2 inline-block align-[1px]" />}
                      <Pieces pieces={item.pieces} locale={locale} />
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
}

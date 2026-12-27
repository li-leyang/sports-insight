import { ArrowLeftRight, Ticket } from "lucide-react";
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
import { Headshot } from "./headshot";
import { KIND_STYLES } from "./kind-styles";
import type { Kind, Person } from "../parse";
import { type AssetView, type Piece, positionLabel, type TradeView } from "../render";

export function KindBadge({ kind, t, className }: { kind: Kind; t: Translate; className?: string }) {
  return (
    <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", KIND_STYLES[kind], className)}>
      {t(`transactions.kinds.${kind}`)}
    </span>
  );
}

const link = "font-medium text-white hover:text-court-300";

function PlayerName({ player, locale }: { player: Person; locale: Locale }) {
  const name = player.id ? playerName({ id: player.id, name: player.name }, locale) : player.name;
  return player.id ? (
    <Link href={localePath(locale, `/players/${player.id}`)} className={link}>
      {name}
    </Link>
  ) : (
    <span className="font-medium text-white">{name}</span>
  );
}

/** A sentence: text, and players (with a small photo) and teams as links. */
function Pieces({ pieces, locale }: { pieces: Piece[]; locale: Locale }) {
  return pieces.map((p, i) => {
    if ("text" in p) return p.text;
    if ("team" in p)
      return (
        <Link key={i} href={localePath(locale, `/teams/${p.team.id}`)} className={link}>
          {p.team.name}
        </Link>
      );
    return (
      <span key={i} className="whitespace-nowrap">
        {p.player.photo && (
          <span className="-mt-0.5 mr-1 inline-block">
            <Headshot photo={p.player.photo} size={20} />
          </span>
        )}
        <PlayerName player={p.player} locale={locale} />
      </span>
    );
  });
}

function AssetRow({ asset, locale }: { asset: AssetView; locale: Locale }) {
  if ("pieces" in asset)
    return (
      <li className="flex min-h-9 items-center gap-2.5 text-white/75">
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-full bg-white/[0.06] text-white/45"
        >
          <Ticket className="size-4" />
        </span>
        <span className="min-w-0">
          <Pieces pieces={asset.pieces} locale={locale} />
        </span>
      </li>
    );
  const p = asset.player;
  return (
    <li className="flex items-center gap-2.5">
      <Headshot photo={p.photo} size={32} />
      <span className="grid min-w-0 leading-tight">
        <span className="break-words">
          <PlayerName player={p} locale={locale} />
        </span>
        {p.position && <span className="text-xs text-white/45">{positionLabel(p.position, locale)}</span>}
      </span>
    </li>
  );
}

function TradeSide({
  team,
  name,
  assets,
  locale,
  t,
}: {
  team?: Team;
  name: string;
  assets: AssetView[];
  locale: Locale;
  t: Translate;
}) {
  const title = (
    <>
      <TeamLogo src={team?.logo} name={name} size={24} />
      <span className="truncate">{t("transactions.gets", { team: name })}</span>
    </>
  );
  return (
    <div className="grid min-w-0 content-start gap-2.5">
      {team ? (
        <Link
          href={localePath(locale, `/teams/${team.id}`)}
          className="flex items-center gap-2 text-sm font-semibold hover:text-court-300"
        >
          {title}
        </Link>
      ) : (
        <span className="flex items-center gap-2 text-sm font-semibold">{title}</span>
      )}
      {assets.length ? (
        <ul className="grid gap-2 text-sm">
          {assets.map((a, i) => (
            <AssetRow key={i} asset={a} locale={locale} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-white/40">{t("transactions.notListed")}</p>
      )}
    </div>
  );
}

/** A two-team trade as two columns: what each team gets. The list's own team is on the left. */
function Trade({
  trade,
  filedBy,
  listTeam,
  teams,
  locale,
  t,
}: {
  trade: TradeView;
  filedBy?: Team;
  listTeam?: string;
  teams: Map<string, Team>;
  locale: Locale;
  t: Translate;
}) {
  const other = trade.other.id ? teams.get(trade.other.id) : undefined;
  const sides = [
    { team: filedBy, name: filedBy ? teamName(filedBy, locale, true) : "", assets: trade.ours },
    { team: other, name: other ? teamName(other, locale, true) : trade.other.name, assets: trade.theirs },
  ];
  if (listTeam && trade.other.id === listTeam) sides.reverse();
  return (
    // Phones: one side above the other, so names have the width to show in full.
    <div className="grid grid-cols-1 gap-3 rounded-xl bg-white/[0.03] p-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      <TradeSide {...sides[0]} locale={locale} t={t} />
      <ArrowLeftRight aria-hidden className="size-4 rotate-90 justify-self-center text-white/30 sm:mt-1 sm:rotate-0" />
      <TradeSide {...sides[1]} locale={locale} t={t} />
    </div>
  );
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
 * Transactions grouped by day, newest first. Each shows its team (unless it is the list's own), a tag for
 * every kind of move in it, and its sentences, with players and teams linked; two-team trades show what each
 * side gets. Chinese notes keep ESPN's English as a tooltip.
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
              const filedBy = item.teamId ? teams.get(item.teamId) : undefined;
              const shownTeam = filedBy && filedBy.id !== listTeam ? filedBy : undefined;
              return (
                <li key={i} className="flex gap-3 rounded-2xl bg-white/[0.04] p-3">
                  {shownTeam && (
                    <Link
                      href={localePath(locale, `/teams/${shownTeam.id}`)}
                      // Phones: the logo sits in the team line, so the note gets the whole width.
                      className="hidden shrink-0 sm:block"
                      aria-hidden
                      tabIndex={-1}
                    >
                      <TeamLogo src={shownTeam.logo} name={shownTeam.name} size={32} />
                    </Link>
                  )}
                  <div className="grid min-w-0 flex-1 gap-2" title={locale === "zh" ? item.note : undefined}>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {shownTeam && (
                        <Link
                          href={localePath(locale, `/teams/${shownTeam.id}`)}
                          className="flex items-center gap-2 text-sm font-semibold hover:text-court-300"
                        >
                          <TeamLogo src={shownTeam.logo} name="" size={22} className="sm:hidden" />
                          {teamName(shownTeam, locale, true)}
                        </Link>
                      )}
                      {item.kinds.map((kind) => (
                        <KindBadge key={kind} kind={kind} t={t} />
                      ))}
                    </div>
                    {item.blocks.map((block, j) =>
                      block.trade && filedBy ? (
                        <Trade
                          key={j}
                          trade={block.trade}
                          filedBy={filedBy}
                          listTeam={listTeam}
                          teams={teams}
                          locale={locale}
                          t={t}
                        />
                      ) : (
                        <p key={j} className="text-sm leading-relaxed break-words text-white/70">
                          <Pieces pieces={block.pieces} locale={locale} />
                        </p>
                      ),
                    )}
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

import { ArrowUpRight, Flag, History, Trophy } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import type { Locale } from "@/i18n/config";
import { intlLocale } from "@/i18n/config";
import { franchiseName } from "@/i18n/names";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { formatDay, seasonLabel } from "@/lib/format";
import type { SingleGame } from "../api";
import type { Board, CareerKey, Climb, Milestone } from "../model";

/** A player as the page shows them: localized name and headshot, resolved on the server. */
export interface ShownPlayer {
  name: string;
  photo?: string;
}
export type Who = (entry: { espnId?: string; name: string }) => ShownPlayer;

function PlayerLink({
  id,
  locale,
  children,
  className,
}: {
  id?: string;
  locale: Locale;
  children: ReactNode;
  className?: string;
}) {
  return id ? (
    <Link href={localePath(locale, `/players/${id}`)} className={cn("hover:underline", className)}>
      {children}
    </Link>
  ) : (
    <span className={className}>{children}</span>
  );
}

function Avatar({ photo, big }: { photo?: string; big?: boolean }) {
  return (
    <span className={cn("relative shrink-0 overflow-hidden rounded-full bg-white/8", big ? "size-10" : "size-8")}>
      {photo && <Image src={photo} alt="" fill sizes="40px" className="object-cover object-top" />}
    </span>
  );
}

const SHOWN_MILESTONES = 8;

/** A list that shows its first few items and the rest behind a "show all" toggle (works without JavaScript). */
function Collapsible({ items, label }: { items: ReactNode[]; label: string }) {
  return (
    <div className="group">
      <ul className="divide-y divide-white/5">
        {items.map((item, i) => (
          <li
            key={i}
            className={cn("flex items-center gap-3 py-2", i >= SHOWN_MILESTONES && "hidden group-has-[:checked]:flex")}
          >
            {item}
          </li>
        ))}
      </ul>
      {items.length > SHOWN_MILESTONES && (
        <label className="mt-3 flex h-10 cursor-pointer items-center justify-center rounded-full bg-white/[0.06] text-sm font-semibold text-white/70 select-none group-has-[:checked]:hidden hover:bg-white/10 hover:text-white">
          <input type="checkbox" className="sr-only" />
          {label}
        </label>
      )}
    </div>
  );
}

/** Whom active players have passed on the all-time lists this season, and whom they're about to pass. */
export function Milestones({
  climbs,
  next,
  season,
  who,
  locale,
  t,
}: {
  climbs: Climb[];
  next: Milestone[];
  season: number;
  who: Who;
  locale: Locale;
  t: Translate;
}) {
  const number = (n: number) => new Intl.NumberFormat(intlLocale[locale]).format(n);
  const list = new Intl.ListFormat(intlLocale[locale], { type: "conjunction" });
  const row = (player: ShownPlayer, text: string, total: number) => (
    <>
      <Avatar photo={player.photo} />
      <p className="min-w-0 flex-1 leading-snug">{text}</p>
      <span className="shrink-0 rounded-full bg-white/[0.06] px-2.5 py-1 text-xs font-semibold text-white/70 tabular">
        {number(total)}
      </span>
    </>
  );
  const climbed = climbs.map((c) => {
    const player = who(c.player);
    return row(
      player,
      t("records.passed", {
        player: player.name,
        other: list.format(c.passed.map((o) => who(o).name)),
        rank: c.rank,
        stat: t(`records.boards.${c.key}`),
      }),
      c.player.total,
    );
  });
  const upcoming = next.map((m) => {
    const player = who(m.player);
    return row(
      player,
      t("records.next", {
        player: player.name,
        other: who(m.other).name,
        rank: m.rank,
        stat: t(`records.boards.${m.key}`),
        n: number(m.needed ?? 0),
      }),
      m.player.total,
    );
  });
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader
          title={t("records.passedTitle", { season: seasonLabel(season) })}
          icon={<ArrowUpRight className="size-4 text-mint-400" />}
        />
        {climbed.length ? (
          <Collapsible items={climbed} label={t("records.showAll", { n: climbed.length })} />
        ) : (
          <p className="text-white/50">{t("records.nothingYet")}</p>
        )}
      </Card>
      <Card>
        <CardHeader title={t("records.nextTitle")} icon={<Flag className="size-4 text-gold-400" />} />
        {upcoming.length ? (
          <Collapsible items={upcoming} label={t("records.showAll", { n: upcoming.length })} />
        ) : (
          <p className="text-white/50">{t("records.noneClose")}</p>
        )}
      </Card>
    </div>
  );
}

/** Links to each career board; the chosen one is highlighted. */
export function BoardPicker({ keys, current, t }: { keys: CareerKey[]; current: CareerKey; t: Translate }) {
  return (
    <nav aria-label={t("records.careerTitle")} className="flex flex-wrap gap-2">
      {keys.map((key) => (
        <Link
          key={key}
          href={`?view=players&board=${key}`}
          scroll={false}
          aria-current={key === current ? "page" : undefined}
          className={cn(
            "rounded-full px-3.5 py-1.5 text-sm font-medium capitalize transition",
            key === current ? "bg-court-400 text-ink-950" : "bg-white/[0.06] text-white/70 hover:text-white",
          )}
        >
          {t(`records.boards.${key}`)}
        </Link>
      ))}
    </nav>
  );
}

/** One all-time career list: rank, player, total and games, with active players highlighted. */
export function CareerBoard({ board, who, locale, t }: { board: Board; who: Who; locale: Locale; t: Translate }) {
  const number = (n: number) => new Intl.NumberFormat(intlLocale[locale]).format(n);
  const showGames = board.leaders.some((l) => l.games);
  const title = t("records.boardTitle", { stat: t(`records.boards.${board.key}`) });
  const note =
    board.source === "ESPN"
      ? t("records.espnSince", { season: seasonLabel(board.since ?? 2001) })
      : t("records.source", {
          date: board.asOf ? formatDay(board.asOf, locale, { weekday: undefined, year: "numeric" }) : "",
        });
  return (
    <Card className="p-4 sm:p-6">
      <CardHeader title={title} icon={<Trophy className="size-4" />} />
      <div className="group">
        <ol aria-label={title} className="grid grid-cols-1 gap-0.5">
          {board.leaders.map((l, i) => {
            const p = who(l);
            return (
              <li
                key={`${l.espnId ?? l.name}`}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-2 py-1.5",
                  l.active && "bg-court-400/10 ring-1 ring-court-400/25 ring-inset",
                  i >= 25 && "hidden group-has-[:checked]:flex",
                )}
              >
                <span className="w-6 text-right text-sm text-white/45 tabular">{i + 1}</span>
                <Avatar photo={p.photo} big={i === 0} />
                <span className="min-w-0 flex-1">
                  <PlayerLink
                    id={l.espnId}
                    locale={locale}
                    className={cn("block truncate", i === 0 ? "font-semibold" : "font-medium")}
                  >
                    {p.name}
                  </PlayerLink>
                  {(l.active || l.hallOfFame) && (
                    <span className="flex gap-1.5 text-xs">
                      {l.active && <span className="font-semibold text-court-300">{t("records.active")}</span>}
                      {l.hallOfFame && <span className="text-gold-400/80">{t("records.hallOfFame")}</span>}
                    </span>
                  )}
                </span>
                {showGames && (
                  <span className="hidden w-28 text-right text-sm whitespace-nowrap text-white/45 tabular sm:block">
                    {l.games ? t("records.games", { n: number(l.games) }) : ""}
                  </span>
                )}
                <span
                  className={cn(
                    "w-20 text-right tabular",
                    i === 0 ? "text-xl font-bold text-gold-400" : "font-semibold",
                  )}
                >
                  {number(l.total)}
                </span>
              </li>
            );
          })}
        </ol>
        {board.leaders.length > 25 && (
          <label className="mt-3 flex h-10 cursor-pointer items-center justify-center rounded-full bg-white/[0.06] text-sm font-semibold text-white/70 select-none group-has-[:checked]:hidden hover:bg-white/10 hover:text-white">
            <input type="checkbox" className="sr-only" />
            {t("records.showAll", { n: board.leaders.length })}
          </label>
        )}
      </div>
      <p className="mt-4 text-xs text-white/40">
        {note}
        {board.key === "technicalFouls" && ` ${t("records.withPlayoffs")}`}
      </p>
    </Card>
  );
}

/** The best single games for each stat: number, player, date and matchup. */
export function SingleGameRecords({
  boards,
  who,
  locale,
  t,
}: {
  boards: { key: string; games: SingleGame[] }[];
  who: Who;
  locale: Locale;
  t: Translate;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {boards.map((b) => (
        <Card key={b.key} className="p-4 sm:p-5">
          <CardHeader
            title={t(`records.boards.${b.key as CareerKey}`)}
            icon={<History className="size-4" />}
            className="mb-3"
          />
          <ol
            aria-label={t("records.mostInGame", { stat: t(`records.boards.${b.key as CareerKey}`) })}
            className="grid gap-1"
          >
            {b.games.slice(0, 10).map((g, i) => {
              const p = who(g);
              return (
                <li
                  key={`${g.espnId ?? g.name}-${g.date}-${i}`}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-1.5 py-1.5",
                    g.active && "bg-court-400/10 ring-1 ring-court-400/25 ring-inset",
                  )}
                >
                  <span
                    className={cn(
                      "w-9 text-right tabular",
                      i === 0 ? "text-xl font-bold text-gold-400" : "font-semibold",
                    )}
                  >
                    {g.value}
                  </span>
                  <span className="min-w-0 flex-1">
                    <PlayerLink id={g.espnId} locale={locale} className="block truncate font-medium">
                      {p.name}
                    </PlayerLink>
                    <span className="block truncate text-xs text-white/45">
                      {[
                        g.date && formatDay(g.date, locale, { weekday: undefined, year: "numeric" }),
                        g.opponent && t("records.against", { team: franchiseName(g.opponent, locale) }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
        </Card>
      ))}
    </div>
  );
}

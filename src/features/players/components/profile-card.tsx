import { Hexagon } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { dayIn } from "@/features/calendar/model";
import { profileStats } from "@/features/stats/api";
import { intlLocale, type Locale } from "@/i18n/config";
import { playerName } from "@/i18n/player-names";
import type { Translate } from "@/i18n/translator";
import { getAllPlayers } from "@/lib/espn/client";
import type { PlayerDetail } from "@/lib/nba/types";
import { getTimeZone } from "@/lib/time-zone";
import { cn } from "@/lib/cn";
import { type Axis, type AxisScore, type Comparison, playerProfile, type Tier } from "../profile";
import { ProfileViews, type ProfileViewData } from "./profile-views";

/** Gold for the stars, blue for starters, plain for the rest. */
const TIER_STYLE: Record<Tier, string> = {
  superstar: "bg-gold-400/15 text-gold-400",
  allStar: "bg-gold-400/15 text-gold-400",
  qualityStarter: "bg-sky-400/15 text-sky-400",
  starter: "bg-sky-400/15 text-sky-400",
  rotation: "bg-white/[0.06] text-white/70",
  bench: "bg-white/[0.06] text-white/70",
};

/**
 * The player's six-axis profile this regular season, at their position and league-wide, with the type of
 * player and level it gives, from every rotation player's numbers in the box scores. Nothing without games
 * this season.
 */
export async function ProfileCard({ player, locale, t }: { player: PlayerDetail; locale: Locale; t: Translate }) {
  const tz = await getTimeZone(); // request time, so the clock can be read
  const [league, rostered] = await Promise.all([
    profileStats(dayIn(new Date().toISOString(), tz)).catch((error: unknown) => {
      console.error(error);
      return undefined;
    }),
    // Positions, which box scores don't have. Players no longer on a roster just aren't in a position's pool.
    getAllPlayers().catch(() => []),
  ]);
  if (!league) return null;
  const positions = new Map(rostered.map((p) => [p.id, p.position]));
  positions.set(player.id, player.position ?? positions.get(player.id));
  const entries = league.players.map((p) => ({ id: p.id, stats: p.stats, position: positions.get(p.id) }));
  const own = entries.find((e) => e.id === player.id);
  const profile = own && playerProfile(own, entries);
  if (!own || !profile) return null;

  const s = own.stats;
  const one = new Intl.NumberFormat(intlLocale[locale], { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const f = (v: number | undefined) => (v === undefined ? "-" : one.format(v));
  const pct = (v: number | undefined) => (v === undefined ? "-" : `${one.format(v)}%`);
  const per36 = (v: number) => f(s.min > 0 ? (36 * v) / s.min : 0);
  const vars: Record<Axis, Record<string, string>> = {
    scoring: { pts36: per36(s.pts), pts: f(s.pts) },
    shooting: { tpm36: per36(s.tpm), tp: pct(s.tpPct), ft: pct(s.ftPct) },
    efficiency: { ts: pct(s.tsPct), usg: pct(s.usgPct) },
    rebounding: { reb: pct(s.rebPct), rpg: f(s.reb) },
    defense: {
      stl: pct(s.stlPct),
      blk: pct(s.blkPct),
      rapm: s.defenseRapm === undefined ? "-" : `${s.defenseRapm >= 0 ? "+" : ""}${one.format(s.defenseRapm)}`,
    },
    playmaking: { ast: pct(s.astPct), astTo: f(s.astTo) },
  };
  const axisName = (a: AxisScore) => t(`player.profile.axes.${a.axis}`);
  const list = (items: string[]) => items.join(locale === "zh" ? "、" : ", ");
  const view = (c: Comparison): ProfileViewData => ({
    key: c.group ? "position" : "league",
    label: t(c.group ? "player.profile.vsPosition" : "player.profile.vsLeague"),
    axes: c.axes.map((a) => ({
      label: axisName(a),
      pct: a.pct,
      detail: t(`player.profile.details.${a.axis}`, vars[a.axis]),
    })),
    summary: [
      c.strengths.length > 0 &&
        t("player.profile.strengths", {
          list: list(
            c.strengths.map((a) =>
              t(c.group ? "player.profile.topPosition" : "player.profile.top", {
                name: axisName(a),
                n: Math.max(1, 100 - a.pct),
              }),
            ),
          ),
        }),
      c.weakness && t("player.profile.weakness", { name: axisName(c.weakness) }),
    ]
      .filter(Boolean)
      .join(locale === "zh" ? "；" : "; "),
    median: t(c.group ? "player.profile.medianPosition" : "player.profile.median"),
    note: c.group
      ? t("player.profile.notePosition", { n: c.poolSize, group: t(`player.profile.groups.${c.group}`) })
      : t("player.profile.note", { n: c.poolSize }),
  });
  const name = playerName(player, locale);
  const type = profile.archetype;

  return (
    <Card>
      <CardHeader title={t("player.profile.title")} icon={<Hexagon className="size-4" />} />
      <div className="grid gap-1.5">
        <p className="flex flex-wrap items-center gap-2">
          <span className={cn("rounded-full px-3 py-1 text-sm font-semibold", TIER_STYLE[profile.tier])}>
            {t(`player.profile.tiers.${profile.tier}`)}
          </span>
          <span className="rounded-full bg-court-400/15 px-3 py-1 text-sm font-semibold text-court-300">
            {t(`player.profile.types.${type}.name`)}
          </span>
          {profile.alsoType && (
            <span className="text-sm text-white/55">
              {t("player.profile.also", { type: t(`player.profile.types.${profile.alsoType}.name`) })}
            </span>
          )}
        </p>
        <p className="text-xs text-white/45 tabular">
          {/* A player short of the pool is ranked as one more in it. */}
          {t("player.profile.rank", {
            rank: profile.rank,
            n: profile.league.poolSize + (profile.qualified ? 0 : 1),
          })}
          {profile.positionRank &&
            profile.position?.group &&
            ` · ${t("player.profile.positionRank", {
              ...profile.positionRank,
              group: t(`player.profile.groups.${profile.position.group}`),
            })}`}
        </p>
        <p className="leading-relaxed text-white/75">{t(`player.profile.types.${type}.desc`)}</p>
      </div>
      <ProfileViews
        views={[profile.position, profile.league].filter((c) => c !== undefined).map(view)}
        name={name}
        caption={t("player.profile.caption", { name })}
        compareLabel={t("player.profile.compare")}
        footnote={[t("player.profile.method"), !profile.qualified && t("player.profile.fewGames")]
          .filter(Boolean)
          .join(" ")}
      />
    </Card>
  );
}

import { Hexagon } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { dayIn } from "@/features/calendar/model";
import { leagueStats } from "@/features/stats/api";
import type { PlayerStats } from "@/features/stats/model";
import { intlLocale, type Locale } from "@/i18n/config";
import { playerName } from "@/i18n/player-names";
import type { Translate } from "@/i18n/translator";
import type { PlayerDetail } from "@/lib/nba/types";
import { getTimeZone } from "@/lib/time-zone";
import { cn } from "@/lib/cn";
import { type Axis, type AxisScore, playerProfile, type Tier } from "../profile";
import { ProfileHexagon } from "./profile-hexagon";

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
 * The player's six-axis profile this regular season and the type of player it describes, against every
 * rotation player's numbers from the box scores, with their level by Game Score. Nothing without games this season.
 */
export async function ProfileCard({ player, locale, t }: { player: PlayerDetail; locale: Locale; t: Translate }) {
  const tz = await getTimeZone(); // request time, so the clock can be read
  const league = await leagueStats("regular", "season", dayIn(new Date().toISOString(), tz)).catch((error: unknown) => {
    console.error(error);
    return undefined;
  });
  const own = league?.players.find((p) => p.id === player.id)?.stats;
  const profile =
    own &&
    playerProfile(
      own,
      league.players.map((p) => p.stats),
      player.position,
    );
  if (!own || !profile) return null;

  const one = new Intl.NumberFormat(intlLocale[locale], { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const pct = (v: number | undefined) => (v === undefined ? "-" : `${one.format(v)}%`);
  const detail = (axis: Axis, s: PlayerStats) => {
    const f = (v: number) => one.format(v);
    const vars: Record<Axis, Record<string, string>> = {
      scoring: { pts: f(s.pts) },
      shooting: { tpm: f(s.tpm), tpa: f(s.tpa), pct: pct(s.tpPct) },
      efficiency: { ts: pct(s.tsPct) },
      rebounding: { reb: f(s.reb) },
      defense: { stl: f(s.stl), blk: f(s.blk) },
      playmaking: { ast: f(s.ast), tov: f(s.tov) },
    };
    return t(`player.profile.details.${axis}`, vars[axis]);
  };
  const axisName = (a: AxisScore) => t(`player.profile.axes.${a.axis}`);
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
        </p>
        <p className="text-xs text-white/45 tabular">
          {/* A player short of the pool is ranked as one more in it. */}
          {t("player.profile.rank", { rank: profile.rank, n: profile.poolSize + (profile.qualified ? 0 : 1) })}
        </p>
        <p className="leading-relaxed text-white/75">{t(`player.profile.types.${type}.desc`)}</p>
        {(profile.strengths.length > 0 || profile.weakness) && (
          <p className="text-sm text-white/60">
            {[
              profile.strengths.length > 0 &&
                t("player.profile.strengths", {
                  list: profile.strengths
                    .map((a) => t("player.profile.top", { name: axisName(a), n: Math.max(1, 100 - a.pct) }))
                    .join(locale === "zh" ? "、" : ", "),
                }),
              profile.weakness && t("player.profile.weakness", { name: axisName(profile.weakness) }),
            ]
              .filter(Boolean)
              .join(locale === "zh" ? "；" : "; ")}
          </p>
        )}
      </div>
      <div className="mt-4">
        <ProfileHexagon
          axes={profile.axes.map((a) => ({ label: axisName(a), pct: a.pct, detail: detail(a.axis, own) }))}
          name={name}
          caption={t("player.profile.caption", { name })}
        />
      </div>
      <p className="mt-4 text-xs leading-relaxed text-white/40">
        {t("player.profile.note", { n: profile.poolSize })}
        {!profile.qualified && <> {t("player.profile.fewGames")}</>}
      </p>
    </Card>
  );
}

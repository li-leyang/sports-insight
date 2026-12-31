"use client";

import Image from "next/image";
import type { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import type { RosterPlayer } from "../page-data";
import type { LiveView } from "../types";

export interface TeamInfo {
  id: string;
  name: string;
  abbreviation: string;
  logo?: string;
}

/** A player's headshot, or his jersey number in a circle without one. */
export function Headshot({
  player,
  size = 48,
  className,
}: {
  player: RosterPlayer;
  size?: number;
  className?: string;
}) {
  return player.headshot ? (
    <Image
      src={player.headshot}
      alt=""
      width={size}
      height={size}
      className={cn("shrink-0 rounded-full bg-white/10 object-cover object-top", className)}
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-white/10 text-xs font-semibold text-white/60",
        className,
      )}
      style={{ width: size, height: size }}
    >
      {player.jersey ?? "?"}
    </span>
  );
}

/** A team's logo on its light tile. */
export function TeamTile({ team, size = 32 }: { team: TeamInfo; size?: number }) {
  if (!team.logo) return null;
  return (
    <span
      className="grid shrink-0 place-items-center rounded-xl bg-snow/90 p-1"
      style={{ width: size + 8, height: size + 8 }}
    >
      <Image src={team.logo} alt="" width={size} height={size} />
    </span>
  );
}

/**
 * Whether a player has played in the game: on the floor at some point (minutes), or in the starting five. ESPN's
 * box score leaves out (or marks) those who haven't, so they can't be picked.
 */
export function hasPlayed(live: LiveView | undefined, id: string): boolean {
  const l = live?.lines[id];
  return Boolean(l && (l.min > 0 || l.starter));
}

/** "21分 · 8板 · 2助" so far, or nothing before he plays. */
export function lineOf(live: LiveView | undefined, id: string, t: ReturnType<typeof useI18n>["t"]): string | undefined {
  const l = live?.lines[id];
  return l && l.min > 0 ? t("postgame.players.line", { pts: l.pts, reb: l.reb, ast: l.ast }) : undefined;
}

/** How a team stands, in words: "领先 4 分", "赢 3 分", "平分". Nothing before tip-off. */
export function standingOf(
  live: LiveView | undefined,
  teamId: string,
  t: ReturnType<typeof useI18n>["t"],
): string | undefined {
  if (!live || live.state === "pre") return undefined;
  const home = live.home.id === teamId;
  const mine = home ? live.home.score : live.away.score;
  const theirs = home ? live.away.score : live.home.score;
  if (live.state === "post") {
    return mine > theirs ? t("postgame.team.won", { n: mine - theirs }) : t("postgame.team.lost", { n: theirs - mine });
  }
  if (mine === theirs) return t("postgame.team.tied");
  return mine > theirs
    ? t("postgame.team.leads", { n: mine - theirs })
    : t("postgame.team.trails", { n: theirs - mine });
}

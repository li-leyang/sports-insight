"use client";

import { BellRing } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { FreshnessStamp } from "@/components/ui/freshness-stamp";
import { ShowMore } from "@/components/ui/show-more";
import { useI18n } from "@/i18n/client";
import type { LiveMilestones } from "../api";
import { type DescribeContext, describeAlert } from "../describe";
import type { Alert, AlertStatus } from "../model";
import { type ChipTone, MilestoneRow } from "./milestone-row";

/** Alerts shown before "Show all". */
const SHOWN = 3;

const TONE: Record<AlertStatus, ChipTone> = {
  broken: "strong",
  reached: "strong",
  passed: "strong",
  tied: "good",
  extended: "good",
  ended: "muted",
  near: "plain",
};

const ORDER: Record<AlertStatus, number> = {
  broken: 0,
  reached: 1,
  passed: 2,
  tied: 3,
  extended: 4,
  ended: 5,
  near: 6,
};

/**
 * What an alert is about, whatever it says now: a row keeps its open basis as the checks come in and the order
 * moves.
 */
function alertKey(playerId: string, alert: Alert): string {
  const about =
    alert.kind === "threshold"
      ? alert.stat
      : alert.kind === "rank"
        ? `${alert.stat}:${alert.other.espnId ?? alert.other.name}`
        : alert.kind === "high"
          ? `${alert.stat}:${alert.scope}`
          : alert.streak.key;
  return `${playerId}:${alert.kind}:${about}`;
}

/**
 * The milestones and records of the game so far, on the post-game page, kept current by its checks of the live
 * game (every 25 seconds): what was reached, tied or broken first, then what is close. Each line says what it is
 * measured from; the box score is ESPN's live one and can be corrected after the game.
 */
export function LiveAlerts({ milestones, liveAt }: { milestones?: LiveMilestones; liveAt?: string }) {
  const { t, locale } = useI18n();
  const header = (
    <CardHeader
      title={t("milestones.liveTitle")}
      icon={<BellRing className="size-4" />}
      stamp={liveAt && <FreshnessStamp at={liveAt} cadence="live" source={t("sources.espn")} />}
    />
  );
  if (!milestones)
    return (
      <Card role="region" aria-label={t("milestones.liveTitle")} aria-busy>
        {header}
        <p className="text-sm text-white/50">{t("common.loading")}</p>
      </Card>
    );
  if (milestones.notCounted)
    return (
      <Card role="region" aria-label={t("milestones.liveTitle")}>
        {header}
        <p className="text-sm text-white/55">{t(`milestones.notCounted.${milestones.notCounted}`)}</p>
      </Card>
    );
  const byId = new Map(milestones.players.map((p) => [p.id, p]));
  const ctx: DescribeContext = {
    t,
    locale,
    name: (id) => {
      const p = byId.get(id);
      return (locale === "zh" && p?.zh) || p?.name || id;
    },
    otherName: (other) => (locale === "zh" && other.zh) || other.name,
  };
  const rows = milestones.players
    .flatMap((p) => p.alerts.map((alert) => ({ alert, player: p })))
    .sort(
      (a, b) =>
        ORDER[a.alert.status] - ORDER[b.alert.status] ||
        b.player.basis.baseline.career.pts - a.player.basis.baseline.career.pts,
    );
  const row = ({ alert, player }: { alert: Alert; player: (typeof milestones.players)[number] }) => (
    <MilestoneRow
      key={alertKey(player.id, alert)}
      described={describeAlert(alert, player.basis.baseline, player.basis.fetchedAt, ctx)}
      headshot={player.headshot}
      chip={t(`milestones.chip.${alert.status}`)}
      tone={TONE[alert.status]}
    />
  );
  return (
    <Card role="region" aria-label={t("milestones.liveTitle")} aria-live="polite">
      {header}
      {rows.length === 0 ? (
        <p className="text-sm text-white/55">{t("milestones.liveEmpty")}</p>
      ) : (
        <ShowMore
          gap="gap-3"
          more={t("common.showAllCount", { n: rows.length })}
          less={t("common.showLess")}
          rest={
            rows.length > SHOWN && (
              <ul className="divide-y divide-white/5 border-t border-white/5 pt-3">{rows.slice(SHOWN).map(row)}</ul>
            )
          }
        >
          <ul className="divide-y divide-white/5">{rows.slice(0, SHOWN).map(row)}</ul>
        </ShowMore>
      )}
      <p className="mt-4 text-xs leading-relaxed text-white/45">{t("milestones.liveNote")}</p>
      {milestones.unread > 0 && (
        <p className="mt-1 text-xs text-white/45">{t("milestones.unread", { n: milestones.unread })}</p>
      )}
    </Card>
  );
}

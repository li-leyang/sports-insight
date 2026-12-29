/**
 * Sends what is due, at the end of each news run (src/features/brief/ingest.ts): everyone's morning brief at her
 * time, and the breaking news she wants. What to send is decided in select.ts; each push is claimed in push_log
 * before it goes, so a story reaches her once however many runs or outlets see it.
 */
import "server-only";

import { z } from "zod";
import { storyView, teamsPlayingSoon } from "@/features/brief/api";
import { rankForReader } from "@/features/brief/rank";
import type { Writer } from "@/features/brief/store";
import { readBriefAsWriter } from "@/features/brief/store";
import { allTimePlayer } from "@/features/players/all-time";
import type { Locale } from "@/i18n/config";
import { getTeamSchedule } from "@/lib/espn/client";
import type { Game } from "@/lib/nba/types";
import { breakingPayload, morningPayload, type PushPayload } from "./payload";
import {
  type Breaking,
  breakingFor,
  breakingNews,
  morningDue,
  morningStories,
  type PushSettings,
  type StoryWithItems,
} from "./select";
import { type Device, pushTo, vapidKeys } from "./send";

const HOUR = 3_600_000;

const time = z.string().transform((t) => t.slice(0, 5));
const target = z.object({
  user_id: z.string(),
  settings: z.object({
    morning: z.boolean(),
    moves: z.boolean(),
    injuries: z.boolean(),
    scoops: z.boolean(),
    morning_at: time,
    quiet_start: time,
    quiet_end: time,
    time_zone: z.string(),
  }),
  subscriptions: z.array(
    z.object({ endpoint: z.string(), p256dh: z.string(), auth: z.string(), locale: z.enum(["en", "zh"]) }),
  ),
  games: z.array(z.object({ game_id: z.string(), team_id: z.string() })),
  sent_last_hour: z.number(),
  last_morning: z.string().nullish(),
  subscribed_at: z.string(),
});

const claimed = z.array(z.object({ user_id: z.string(), key: z.string() }));

async function rpc(w: Writer, name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await w.db.rpc(name as never, { token: w.token, ...args } as never);
  if (error) throw new Error(`Push: ${name} failed: ${JSON.stringify(error)}`);
  return data;
}

const settingsOf = (s: z.infer<typeof target>["settings"]): PushSettings => ({
  morning: s.morning,
  moves: s.moves,
  injuries: s.injuries,
  scoops: s.scoops,
  morningAt: s.morning_at,
  quietStart: s.quiet_start,
  quietEnd: s.quiet_end,
  timeZone: s.time_zone,
});

interface Plan {
  userId: string;
  devices: (Device & { locale: Locale })[];
  morning?: { key: string; stories: StoryWithItems[]; date: string };
  breaking: Breaking[];
  teamsSoon: Set<string>;
}

export interface DeliveryResult {
  /** Readers with a device on. */
  readers: number;
  sent: number;
  gone: number;
  failed: number;
}

/** Sends what is due now. Nothing (and no reads) when VAPID keys aren't set or nobody has turned notifications on. */
export async function deliverPushes(w: Writer, now: Date): Promise<DeliveryResult> {
  const keys = vapidKeys();
  const result: DeliveryResult = { readers: 0, sent: 0, gone: 0, failed: 0 };
  if (!keys) return result;
  const targets = z.array(target).parse(await rpc(w, "push_targets", {}));
  result.readers = targets.length;
  if (!targets.length) return result;

  const since = new Date(now.getTime() - 24 * HOUR).toISOString();
  const brief = await readBriefAsWriter(w, { stories: since, changes: since });
  const news = breakingNews(brief.stories);

  // The games each covers, from the team schedules (cached), for her teams playing in the next three days.
  const teamIds = [...new Set(targets.flatMap((t) => t.games.map((g) => g.team_id)))];
  const schedules = await Promise.all(teamIds.map((id) => getTeamSchedule(id).catch(() => [] as Game[])));
  const games = new Map(schedules.flat().map((g) => [g.id, g]));
  const fame = (id: string) => allTimePlayer(id)?.fame ?? 0;

  const plans: Plan[] = targets.map((t) => {
    const settings = settingsOf(t.settings);
    const teamsSoon = teamsPlayingSoon(
      t.games.flatMap((g) => games.get(g.game_id) ?? []),
      now.getTime(),
    );
    const key = morningDue(settings, now, t.last_morning ?? undefined);
    const stories = key ? morningStories(rankForReader(brief.stories, now.getTime(), teamsSoon), now) : [];
    return {
      userId: t.user_id,
      devices: t.subscriptions,
      morning: key && stories.length ? { key, stories, date: key.slice("morning:".length) } : undefined,
      breaking: breakingFor(
        { settings, teamsSoon, sentLastHour: t.sent_last_hour, subscribedAt: t.subscribed_at },
        news,
        now,
        fame,
      ),
      teamsSoon,
    };
  });

  const rows = plans.flatMap((p) => [
    ...(p.morning ? [{ user_id: p.userId, key: p.morning.key, kind: "morning" }] : []),
    ...p.breaking.map((b) => ({ user_id: p.userId, key: b.story.id, kind: "breaking" })),
  ]);
  if (!rows.length) return result;
  const won = new Set(claimed.parse(await rpc(w, "push_claim", { rows })).map((c) => `${c.user_id} ${c.key}`));

  const views = new Map<string, Promise<Awaited<ReturnType<typeof storyView>>>>();
  const view = (s: StoryWithItems, locale: Locale) => {
    const k = `${locale} ${s.id}`;
    if (!views.has(k)) views.set(k, storyView(s, locale, new Set(), brief));
    return views.get(k)!;
  };

  const delivered: string[] = [];
  const gone: string[] = [];
  const sends: Promise<void>[] = [];
  const send = (device: Device, payload: PushPayload) =>
    sends.push(
      pushTo(device, payload, keys).then((outcome) => {
        if (outcome === "sent") delivered.push(device.endpoint);
        else if (outcome === "gone") gone.push(device.endpoint);
        result[outcome === "sent" ? "sent" : outcome === "gone" ? "gone" : "failed"]++;
      }),
    );

  for (const p of plans)
    for (const device of p.devices) {
      const { morning } = p;
      if (morning && won.has(`${p.userId} ${morning.key}`)) {
        const stories = await Promise.all(morning.stories.map((s) => view(s, device.locale)));
        send(device, morningPayload(stories, device.locale, morning.date));
      }
      for (const b of p.breaking)
        if (won.has(`${p.userId} ${b.story.id}`))
          send(device, breakingPayload(b, await view(b.story, device.locale), device.locale));
    }
  await Promise.all(sends);
  await rpc(w, "push_sent", { delivered: [...new Set(delivered)], gone: [...new Set(gone)] });
  return result;
}

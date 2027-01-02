/**
 * What to push to whom, and when. Pure, unit tested in tests/unit/push-select.test.ts.
 *
 * - The morning brief: once a day, in the 90 minutes from her chosen time (08:00 by default, her time zone): the
 *   top stories in one notification.
 * - Breaking news, as the news job finds it (every 15 minutes): official trades and signings, injury changes for
 *   stars and for teams in her games in the next three days, and the big insiders' scoops: a trade or signing
 *   Shams Charania reports from any outlet that credits him, the other top insiders' via Hoops Rumors.
 * - A story is pushed once; later outlets joining it don't push it again (push_log, claimed before sending).
 * - Quiet hours (00:00 to 07:00 by default): breaking news waits for the morning brief, except a trade.
 * - At most MAX_BREAKING_PER_HOUR breaking pushes an hour; trades go first.
 * - Never anything from before she turned notifications on.
 */
import { creditTier, PUSHED_INSIDERS } from "@/features/brief/insiders";
import { MOVES, type NewsItem, type Story } from "@/features/brief/model";
import { STAR_FAME } from "@/features/brief/rank";
import { dateTimeFormat } from "@/lib/intl";

type PushCategory = "morning" | "moves" | "injuries" | "scoops";

export interface PushSettings {
  morning: boolean;
  moves: boolean;
  injuries: boolean;
  scoops: boolean;
  /** "HH:MM", her time. */
  morningAt: string;
  quietStart: string;
  quietEnd: string;
  timeZone: string;
}

export const DEFAULT_SETTINGS: PushSettings = {
  morning: true,
  moves: true,
  injuries: true,
  scoops: true,
  morningAt: "08:00",
  quietStart: "00:00",
  quietEnd: "07:00",
  timeZone: "America/New_York",
};

export const MAX_BREAKING_PER_HOUR = 3;
/** The morning brief goes out within this long after her time (the schedule runs every 15 minutes, give or take). */
const MORNING_WINDOW_MINUTES = 90;
/** Breaking news is news for this long; older, it waits for the morning brief. */
const BREAKING_WINDOW_MS = 3 * 3_600_000;
/** Stories in the morning brief. */
const MORNING_STORIES = 4;

const HOUR = 3_600_000;

/** Minutes after midnight of "HH:MM" (or Postgres's "HH:MM:SS"). */
export function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h % 24) * 60 + (m || 0);
}

/** The date ("2026-12-29") and minutes after midnight at `at` in `timeZone`. */
export function localClock(at: Date, timeZone: string): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    dateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Whether `minutes` falls in [start, end), wrapping past midnight (23:00 to 07:00). Equal ends: never. */
export function inWindow(minutes: number, start: number, end: number): boolean {
  if (start === end) return false;
  return start < end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
}

export function isQuiet(at: Date, settings: Pick<PushSettings, "quietStart" | "quietEnd" | "timeZone">): boolean {
  return inWindow(
    localClock(at, settings.timeZone).minutes,
    minutesOf(settings.quietStart),
    minutesOf(settings.quietEnd),
  );
}

/** The key her morning brief of `now`'s date is logged under, if it is due now; else undefined. */
export function morningDue(settings: PushSettings, now: Date, lastMorning?: string): string | undefined {
  if (!settings.morning) return undefined;
  const { date, minutes } = localClock(now, settings.timeZone);
  const start = minutesOf(settings.morningAt);
  const key = `morning:${date}`;
  if (lastMorning === key) return undefined;
  return inWindow(minutes, start, (start + MORNING_WINDOW_MINUTES) % 1440) ? key : undefined;
}

export interface StoryWithItems extends Story {
  itemRows: NewsItem[];
}

export interface Breaking {
  story: StoryWithItems;
  category: Exclude<PushCategory, "morning">;
  /** When it became push-worthy: ESPN's change or transaction, or the scoop. */
  at: string;
}

const time = (iso: string) => new Date(iso).getTime();

/**
 * What in the stories is breaking news of each kind, for anyone (`teamsSoon` and `fame` decide the injuries per
 * reader in `breakingFor`).
 */
export function breakingNews(stories: StoryWithItems[]): Breaking[] {
  const out: Breaking[] = [];
  for (const story of stories) {
    // Official: ESPN lists it, or an outlet says the team announced it (src/features/brief/cluster.ts).
    if (["trade", "signing", "extension"].includes(story.topic) && story.status === "official") {
      // ESPN dates a transaction, not the minute: the story's latest item says when it was news.
      out.push({ story, category: "moves", at: story.lastAt });
      continue;
    }
    const change = story.itemRows.filter((i) => i.kind === "injury").at(-1);
    if (story.topic === "injury" && change) {
      out.push({ story, category: "injuries", at: change.publishedAt });
      continue;
    }
    const scoop = scoopItem(story);
    if (scoop) out.push({ story, category: "scoops", at: scoop.publishedAt });
  }
  return out;
}

/** Outlets whose feeds date items right: Yahoo's partners' dates can be hours off, so a scoop is timed by these. */
const DATED = new Set(["espn", "hoopsrumors", "realgm", "athletic", "cbs"]);

/**
 * The item that makes a story an insider's scoop, if it is one, and says when it broke. Hoops Rumors credits
 * each insider carefully, so it is enough for any of them. A move Shams broke counts from any outlet that credits
 * him: the earliest well-dated one, else the earliest.
 */
function scoopItem(story: StoryWithItems): NewsItem | undefined {
  const by = story.firstReporter;
  if (!by || !PUSHED_INSIDERS.has(by)) return undefined;
  const credited = story.itemRows.filter((i) => i.reporter === by);
  const viaHoopsRumors = credited.find((i) => i.source === "hoopsrumors");
  if (creditTier(by) !== "lead" || !MOVES.includes(story.topic)) return viaHoopsRumors;
  const first = (items: NewsItem[]) =>
    [...items].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))[0] as NewsItem | undefined;
  return first(credited.filter((i) => DATED.has(i.source))) ?? first(credited);
}

export interface Reader {
  settings: PushSettings;
  /** Teams in the games she covers in the next three days. */
  teamsSoon: ReadonlySet<string>;
  /** Breaking pushes she had in the last hour. */
  sentLastHour: number;
  /** When she first turned notifications on (ISO). */
  subscribedAt: string;
}

/**
 * The breaking news to push her now, most important first, within the hour's cap. `sent` says whether a story
 * was pushed to her before (the claim in push_log has the last word).
 */
export function breakingFor(
  reader: Reader,
  news: Breaking[],
  now: Date,
  fame: (playerId: string) => number,
  sent: (storyId: string) => boolean = () => false,
): Breaking[] {
  const { settings } = reader;
  const quietNow = isQuiet(now, settings);
  const wanted = news.filter((b) => {
    if (!settings[b.category] || sent(b.story.id)) return false;
    const at = time(b.at);
    if (now.getTime() - at > BREAKING_WINDOW_MS || at < time(reader.subscribedAt)) return false;
    if (b.category === "injuries") {
      const star = b.story.players.slice(0, 1).some((p) => fame(p) >= STAR_FAME);
      if (!star && !b.story.teams.some((t) => reader.teamsSoon.has(t))) return false;
    }
    // A trade comes through quiet hours; anything else that broke in them waits for the morning brief.
    const trade = b.story.topic === "trade";
    return trade || (!quietNow && !isQuiet(new Date(at), settings));
  });
  const order = (b: Breaking) => (b.story.topic === "trade" ? 1000 : 0) + b.story.score;
  return wanted.sort((a, b) => order(b) - order(a)).slice(0, Math.max(0, MAX_BREAKING_PER_HOUR - reader.sentLastHour));
}

/** Her morning brief's stories: the top of the brief as Today ranks it for her, the last day's only. */
export function morningStories<T extends Pick<Story, "lastAt">>(ranked: T[], now: Date): T[] {
  return ranked.filter((s) => now.getTime() - time(s.lastAt) < 24 * HOUR).slice(0, MORNING_STORIES);
}

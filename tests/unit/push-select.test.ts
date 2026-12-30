import { describe, expect, it } from "vitest";
import type { NewsItem } from "@/features/brief/model";
import {
  type Breaking,
  breakingFor,
  breakingNews,
  DEFAULT_SETTINGS,
  inWindow,
  isQuiet,
  localClock,
  MAX_BREAKING_PER_HOUR,
  minutesOf,
  morningDue,
  morningStories,
  type Reader,
  type StoryWithItems,
} from "@/features/push/select";

const NY = "America/New_York";
// 28 December 2026, in New York (UTC-5).
const ny = (hhmm: string, day = 28) => new Date(`2026-12-${String(day).padStart(2, "0")}T${hhmm}:00-05:00`);

let n = 0;
const item = (over: Partial<NewsItem>): NewsItem => ({
  id: `i${++n}`,
  source: "espn",
  kind: "news",
  topic: "other",
  title: "t",
  publishedAt: ny("10:00").toISOString(),
  players: [],
  teams: [],
  ...over,
});
const story = (over: Partial<StoryWithItems> & Pick<StoryWithItems, "itemRows">): StoryWithItems => ({
  id: over.itemRows[0].id,
  topic: "other",
  status: "official",
  headlineId: over.itemRows[0].id,
  players: [],
  teams: [],
  firstAt: over.itemRows[0].publishedAt,
  lastAt: over.itemRows.at(-1)!.publishedAt,
  outlets: over.itemRows.length,
  score: 10,
  heat: {},
  items: over.itemRows.map((i) => i.id),
  ...over,
});

describe("clock", () => {
  it("reads minutes and local dates", () => {
    expect(minutesOf("08:00")).toBe(480);
    expect(minutesOf("07:30:00")).toBe(450);
    expect(localClock(new Date("2026-12-29T03:30:00Z"), NY)).toEqual({ date: "2026-12-28", minutes: 22 * 60 + 30 });
    expect(localClock(new Date("2026-12-29T03:30:00Z"), "Asia/Shanghai")).toEqual({ date: "2026-12-29", minutes: 690 });
  });

  it("knows windows that wrap past midnight", () => {
    expect(inWindow(30, 0, 420)).toBe(true);
    expect(inWindow(420, 0, 420)).toBe(false);
    expect(inWindow(23 * 60 + 30, 23 * 60, 7 * 60)).toBe(true);
    expect(inWindow(6 * 60, 23 * 60, 7 * 60)).toBe(true);
    expect(inWindow(12 * 60, 23 * 60, 7 * 60)).toBe(false);
    expect(inWindow(100, 300, 300)).toBe(false);
  });

  it("has quiet hours in her time zone", () => {
    const settings = { ...DEFAULT_SETTINGS, timeZone: NY };
    expect(isQuiet(ny("03:00"), settings)).toBe(true);
    expect(isQuiet(ny("07:00"), settings)).toBe(false);
    expect(isQuiet(ny("23:59"), settings)).toBe(false);
  });
});

describe("morningDue", () => {
  const settings = { ...DEFAULT_SETTINGS, timeZone: NY };

  it("is due from her time for 90 minutes, once a day", () => {
    expect(morningDue(settings, ny("07:59"))).toBeUndefined();
    expect(morningDue(settings, ny("08:00"))).toBe("morning:2026-12-28");
    expect(morningDue(settings, ny("09:29"))).toBe("morning:2026-12-28");
    expect(morningDue(settings, ny("09:31"))).toBeUndefined();
    expect(morningDue(settings, ny("08:15"), "morning:2026-12-28")).toBeUndefined();
    expect(morningDue(settings, ny("08:15", 29), "morning:2026-12-28")).toBe("morning:2026-12-29");
  });

  it("follows her time and zone, and can be off", () => {
    expect(morningDue({ ...settings, morningAt: "06:30" }, ny("06:45"))).toBe("morning:2026-12-28");
    expect(morningDue({ ...settings, timeZone: "Asia/Shanghai" }, new Date("2026-12-29T00:10:00Z"))).toBe(
      "morning:2026-12-29",
    );
    expect(morningDue({ ...settings, morning: false }, ny("08:10"))).toBeUndefined();
  });
});

describe("breakingNews", () => {
  it("finds official moves, injury changes and the big insiders' scoops", () => {
    const official = story({
      topic: "trade",
      itemRows: [item({ topic: "trade" }), item({ kind: "transaction", source: "espn-transactions", topic: "trade" })],
    });
    const reported = story({ topic: "trade", status: "report", itemRows: [item({ topic: "trade" })] });
    const injury = story({
      topic: "injury",
      itemRows: [item({ kind: "injury", source: "espn-injuries", topic: "injury" })],
    });
    const scoop = story({
      topic: "signing",
      status: "report",
      firstReporter: "Shams Charania",
      itemRows: [item({ source: "hoopsrumors", reporter: "Shams Charania", topic: "signing" })],
    });
    const otherReporter = story({
      firstReporter: "Kelly Iko",
      itemRows: [item({ source: "hoopsrumors", reporter: "Kelly Iko" })],
    });
    const news = breakingNews([official, reported, injury, scoop, otherReporter]);
    expect(news.map((b) => [b.story.id, b.category])).toEqual([
      [official.id, "moves"],
      [injury.id, "injuries"],
      [scoop.id, "scoops"],
    ]);
  });
});

describe("scoops", () => {
  it("pushes a trade Shams broke from any outlet that credits him, timed by a well-dated one", () => {
    const trade = story({
      topic: "trade",
      status: "report",
      firstReporter: "Shams Charania",
      itemRows: [
        // Yahoo's partners' dates can be hours off.
        item({ source: "yahoo", reporter: "Shams Charania", topic: "trade", publishedAt: ny("05:34").toISOString() }),
        item({ source: "espn", reporter: "Shams Charania", topic: "trade", publishedAt: ny("13:35").toISOString() }),
        item({ source: "realgm", reporter: "ESPN", topic: "trade", publishedAt: ny("13:54").toISOString() }),
      ],
    });
    expect(breakingNews([trade]).map((b) => [b.category, b.at])).toEqual([["scoops", ny("13:35").toISOString()]]);
    const yahooOnly = story({
      topic: "signing",
      status: "report",
      firstReporter: "Shams Charania",
      itemRows: [item({ source: "yahoo", reporter: "Shams Charania", topic: "signing" })],
    });
    expect(breakingNews([yahooOnly]).map((b) => b.category)).toEqual(["scoops"]);
  });

  it("needs Hoops Rumors for the other top insiders, and for Shams's news that isn't a move", () => {
    const stein = story({
      topic: "trade",
      status: "report",
      firstReporter: "Marc Stein",
      itemRows: [item({ source: "realgm", reporter: "Marc Stein", topic: "trade" })],
    });
    const windhorst = story({
      topic: "trade",
      status: "report",
      firstReporter: "Brian Windhorst",
      itemRows: [item({ source: "hoopsrumors", reporter: "Brian Windhorst", topic: "trade" })],
    });
    const column = story({
      topic: "other",
      firstReporter: "Shams Charania",
      itemRows: [item({ source: "yahoo", reporter: "Shams Charania" })],
    });
    expect(breakingNews([stein, windhorst, column]).map((b) => b.story.id)).toEqual([windhorst.id]);
  });

  it("pushes a move the team announced as official", () => {
    const announced = story({ topic: "signing", itemRows: [item({ source: "hoopsrumors", topic: "signing" })] });
    expect(breakingNews([announced]).map((b) => b.category)).toEqual(["moves"]);
  });
});

describe("breakingFor", () => {
  const reader = (over: Partial<Reader> = {}): Reader => ({
    settings: { ...DEFAULT_SETTINGS, timeZone: NY },
    teamsSoon: new Set(["9"]),
    sentLastHour: 0,
    subscribedAt: ny("00:00", 1).toISOString(),
    ...over,
  });
  const fame = (id: string) => ({ "3975": 78 })[id] ?? 0;
  const at = (hhmm: string) => ny(hhmm).toISOString();
  const news = (over: Partial<StoryWithItems>, category: Breaking["category"], when: string): Breaking => ({
    story: story({ itemRows: [item({ publishedAt: at(when) })], ...over }),
    category,
    at: at(when),
  });
  const ids = (list: Breaking[]) => list.map((b) => b.story.id);

  it("pushes injuries only for stars and teams in her games", () => {
    const star = news({ topic: "injury", players: ["3975"], teams: ["9"] }, "injuries", "10:00");
    const hers = news({ topic: "injury", players: ["1"], teams: ["9"] }, "injuries", "10:00");
    const neither = news({ topic: "injury", players: ["2"], teams: ["20"] }, "injuries", "10:00");
    expect(ids(breakingFor(reader(), [star, hers, neither], ny("10:05"), fame))).toEqual([
      star.story.id,
      hers.story.id,
    ]);
  });

  it("pushes a story once, only what she wants, while it is news, and nothing from before she subscribed", () => {
    const scoop = news({ topic: "signing" }, "scoops", "10:00");
    expect(breakingFor(reader(), [scoop], ny("10:05"), fame, (id) => id === scoop.story.id)).toEqual([]);
    expect(
      breakingFor(reader({ settings: { ...reader().settings, scoops: false } }), [scoop], ny("10:05"), fame),
    ).toEqual([]);
    expect(breakingFor(reader(), [scoop], ny("13:30"), fame)).toEqual([]);
    expect(breakingFor(reader({ subscribedAt: at("10:01") }), [scoop], ny("10:05"), fame)).toEqual([]);
    expect(ids(breakingFor(reader(), [scoop], ny("10:05"), fame))).toEqual([scoop.story.id]);
  });

  it("holds breaking news in quiet hours for the morning brief, except a trade", () => {
    const trade = news({ topic: "trade" }, "moves", "03:00");
    const signing = news({ topic: "signing" }, "moves", "03:00");
    expect(ids(breakingFor(reader(), [trade, signing], ny("03:05"), fame))).toEqual([trade.story.id]);
    // After quiet hours, what broke in them still waits for the morning brief.
    expect(ids(breakingFor(reader(), [signing], ny("07:05"), fame))).toEqual([]);
  });

  it("sends at most a few an hour, trades first", () => {
    const list = [1, 2, 3, 4].map((i) => news({ topic: "signing", score: 20 - i }, "moves", "10:00"));
    const trade = news({ topic: "trade", score: 1 }, "moves", "10:00");
    const picked = breakingFor(reader(), [...list, trade], ny("10:05"), fame);
    expect(picked).toHaveLength(MAX_BREAKING_PER_HOUR);
    expect(picked[0].story.id).toBe(trade.story.id);
    expect(breakingFor(reader({ sentLastHour: MAX_BREAKING_PER_HOUR }), [trade], ny("10:05"), fame)).toEqual([]);
    expect(breakingFor(reader({ sentLastHour: MAX_BREAKING_PER_HOUR - 1 }), list, ny("10:05"), fame)).toHaveLength(1);
  });
});

describe("morningStories", () => {
  it("takes the top few of the last day", () => {
    const now = ny("08:00");
    const s = (hoursAgo: number) => ({ lastAt: new Date(now.getTime() - hoursAgo * 3_600_000).toISOString() });
    const ranked = [s(1), s(30), s(2), s(3), s(4), s(5)];
    expect(morningStories(ranked, now)).toEqual([s(1), s(2), s(3), s(4)]);
  });
});

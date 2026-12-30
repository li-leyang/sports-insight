import { describe, expect, it } from "vitest";
import { clusterItems, similarity, titleWords } from "@/features/brief/cluster";
import type { NewsItem } from "@/features/brief/model";

const WEIGHT: Record<string, number> = {
  espn: 5,
  "espn-transactions": 5,
  athletic: 5,
  hoopsrumors: 4,
  realgm: 3,
  yahoo: 1,
};
const weight = (s: string) => WEIGHT[s] ?? 1;
const rank = () => ({ score: 0, heat: {} });
const at = (hours: number) => new Date(Date.UTC(2026, 11, 28, 12) + hours * 3_600_000).toISOString();

let n = 0;
const item = (over: Partial<NewsItem> & Pick<NewsItem, "title" | "source">): NewsItem => ({
  id: `item-${++n}`,
  kind: "news",
  topic: "other",
  publishedAt: at(0),
  players: [],
  teams: [],
  ...over,
});

const cluster = (items: NewsItem[]) => clusterItems(items, weight, rank);

describe("titleWords and similarity", () => {
  it("compares content words, plurals and possessives folded", () => {
    expect([...titleWords("Nuggets release DeMar DeRozan's contract")]).toEqual([
      "nugget",
      "release",
      "demar",
      "derozan",
      "contract",
    ]);
    expect(similarity("Nuggets waive DeMar DeRozan", "DeMar DeRozan waived by Nuggets")).toBeGreaterThan(0.4);
    expect(similarity("Celtics beat Cavaliers", "Suns hold off Warriors")).toBe(0);
  });
});

describe("clusterItems", () => {
  it("joins every outlet's report of a move into one story, an official one once ESPN lists it", () => {
    const derozan = { players: ["3978"], teams: ["7"], topic: "release" as const };
    const stories = cluster([
      item({
        ...derozan,
        source: "athletic",
        title: "DeMar DeRozan, Nuggets agree to part ways: Sources",
        publishedAt: at(0),
        reporter: "Shams Charania",
      }),
      item({ ...derozan, source: "hoopsrumors", title: "Nuggets Waive DeMar DeRozan", publishedAt: at(2) }),
      item({ ...derozan, source: "yahoo", title: "Nuggets, DeRozan part ways", publishedAt: at(3) }),
      item({
        ...derozan,
        source: "espn-transactions",
        kind: "transaction",
        title: "Waived G DeMar DeRozan.",
        publishedAt: at(4),
      }),
    ]);
    expect(stories).toHaveLength(1);
    const [s] = stories;
    expect(s).toMatchObject({ topic: "release", status: "official", outlets: 4, firstReporter: "Shams Charania" });
    // The heaviest source's article heads it, not ESPN's bare notes of the same weight.
    expect(s.headlineId).toBe(s.items[0]);
    expect(s.id).toBe(s.items[0]);
  });

  it("keeps a reported move a report until ESPN lists it", () => {
    const [s] = cluster([
      item({
        source: "hoopsrumors",
        topic: "trade",
        players: ["3064290"],
        teams: ["12", "7"],
        title: "Clippers, Nuggets discussing Aaron Gordon trade",
      }),
    ]);
    expect(s.status).toBe("report");
  });

  it("makes a move official when an outlet says the team announced it", () => {
    const [s] = cluster([
      item({
        source: "hoopsrumors",
        topic: "trade",
        players: ["6583"],
        teams: ["27", "9"],
        reporter: "Shams Charania",
        title: "Wizards To Trade Anthony Davis To Warriors",
      }),
      item({
        source: "hoopsrumors",
        topic: "trade",
        players: ["6583"],
        teams: ["9", "27"],
        publishedAt: at(20),
        title: "Warriors Officially Acquire Anthony Davis From Wizards",
      }),
    ]);
    expect(s).toMatchObject({
      status: "official",
      firstReporter: "Shams Charania",
      items: [expect.any(String), expect.any(String)],
    });
  });

  it("keeps the first reporter as later outlets confirm, and gives a bare ESPN credit to Shams", () => {
    const base = { topic: "trade" as const, players: ["6583"], teams: ["27", "9"] };
    const [s] = cluster([
      item({ ...base, source: "realgm", reporter: "ESPN", title: "Wizards Trade Anthony Davis To Warriors" }),
      item({
        ...base,
        source: "espn",
        reporter: "Shams Charania",
        publishedAt: at(1),
        title: "Sources: Wizards trade Anthony Davis to Warriors",
      }),
      item({
        ...base,
        source: "athletic",
        reporter: "The Athletic",
        publishedAt: at(2),
        title: "Wizards trade Anthony Davis to Warriors: Sources",
      }),
    ]);
    expect(s).toMatchObject({ status: "report", outlets: 3, firstReporter: "Shams Charania" });
  });

  it("keeps two moves of the same player apart when they are different kinds", () => {
    const p = { players: ["3978"], teams: ["7"] };
    const stories = cluster([
      item({ ...p, source: "espn", topic: "trade", title: "Nuggets trade for DeMar DeRozan" }),
      item({ ...p, source: "espn", topic: "release", title: "Nuggets waive DeMar DeRozan", publishedAt: at(5) }),
    ]);
    expect(stories).toHaveLength(2);
  });

  it("joins an injury change to the outlets reporting it, and keeps two players' changes apart", () => {
    const curry = { players: ["3975"], teams: ["9"], topic: "injury" as const };
    const stories = cluster([
      item({
        ...curry,
        source: "espn-injuries",
        kind: "injury",
        title: "Stephen Curry (Knee): Not listed -> Day-To-Day",
      }),
      item({
        ...curry,
        source: "espn",
        title: "Warriors' Stephen Curry to have MRI on hyperextended knee",
        publishedAt: at(1),
      }),
      item({
        ...curry,
        source: "realgm",
        title: "Stephen Curry Day-To-Day With Bone Bruise In Right Knee",
        publishedAt: at(9),
      }),
      item({
        players: ["6606"],
        teams: ["22"],
        topic: "injury",
        source: "espn-injuries",
        kind: "injury",
        title: "Damian Lillard (Calf): Out -> Questionable",
      }),
    ]);
    expect(stories.map((s) => s.items.length).sort()).toEqual([1, 3]);
    // ESPN's article heads it, over ESPN's injury row of the same weight.
    const curryStory = stories.find((s) => s.players[0] === "3975")!;
    expect(curryStory.headlineId).toBe(curryStory.items[1]);
  });

  it("joins a game's recap and preview by ESPN's game id", () => {
    const stories = cluster([
      item({
        source: "espn",
        kind: "preview",
        topic: "game",
        gameId: "401910208",
        teams: ["5", "2"],
        title: "Boston takes home win streak into matchup with Cleveland",
      }),
      item({
        source: "espn",
        kind: "recap",
        topic: "game",
        gameId: "401910208",
        teams: ["2", "5"],
        title: "Pritchard hits 7 3-pointers, Celtics beat Cavaliers 134-120",
        publishedAt: at(6),
      }),
      item({
        source: "espn",
        kind: "recap",
        topic: "game",
        gameId: "401910209",
        teams: ["21", "9"],
        title: "Suns hold off Warriors 110-107",
        publishedAt: at(6),
      }),
    ]);
    expect(stories).toHaveLength(2);
    // After the game, its recap heads it, not the preview from before.
    const celtics = stories.find((s) => s.gameId === "401910208")!;
    expect(celtics.headlineId).toBe(celtics.items[1]);
  });

  it("ends a story 36 hours after its first item, however many items keep coming", () => {
    // An item every 10 hours, each close to the one before: counted from the last item, this was one story of
    // 50 hours, its first headline leading the brief the whole time.
    const p = { players: ["6583"], teams: ["9"], topic: "other" as const, source: "espn" };
    const stories = cluster(
      [0, 10, 20, 30, 40, 50].map((h) =>
        item({ ...p, title: `Anthony Davis trade reaction day ${h}`, publishedAt: at(h) }),
      ),
    );
    expect(stories.map((s) => s.items.length)).toEqual([4, 2]);
    for (const s of stories) expect(Date.parse(s.lastAt) - Date.parse(s.firstAt)).toBeLessThanOrEqual(36 * 3_600_000);
  });

  it("heads a story that moved on with its latest news, and a move with its first report", () => {
    const curry = { players: ["3975"], teams: ["9"], topic: "injury" as const };
    const [injury] = cluster([
      item({ ...curry, source: "espn", title: "Stephen Curry to have MRI on hyperextended knee" }),
      item({ ...curry, source: "yahoo", title: "Stephen Curry knee MRI: day-to-day", publishedAt: at(14) }),
      item({ ...curry, source: "yahoo", title: "Stephen Curry knee: will sit vs. Rockets", publishedAt: at(26) }),
    ]);
    // ESPN's is the heavier source, but a day old: the latest news heads the story.
    expect(injury.headlineId).toBe(injury.items[1]);
    const ad = { players: ["6583"], teams: ["9", "27"], topic: "trade" as const };
    const [trade] = cluster([
      item({ ...ad, source: "athletic", title: "Wizards trade Anthony Davis to Warriors: Sources" }),
      item({
        ...ad,
        source: "yahoo",
        title: "Anthony Davis trade to Warriors waits for a third team",
        publishedAt: at(20),
      }),
    ]);
    expect(trade.headlineId).toBe(trade.items[0]);
  });

  it("joins an injury change only to a story mainly about its player", () => {
    const stories = cluster([
      item({
        players: ["3975", "3213"],
        teams: ["9"],
        topic: "injury",
        source: "hoopsrumors",
        title: "Stephen Curry day-to-day with bone bruise; Al Horford rests",
      }),
      item({
        players: ["3213"],
        teams: ["9"],
        topic: "injury",
        source: "espn-injuries",
        kind: "injury",
        title: "Al Horford (Rest): Out -> Day-To-Day",
        publishedAt: at(2),
      }),
    ]);
    expect(stories).toHaveLength(2);
  });

  it("starts a new story once the last item is too old", () => {
    const p = { players: ["3975"], teams: ["9"], topic: "injury" as const, source: "espn" };
    const stories = cluster([
      item({ ...p, title: "Stephen Curry to have MRI on knee" }),
      item({ ...p, title: "Stephen Curry knee MRI shows bone bruise", publishedAt: at(40) }),
    ]);
    expect(stories).toHaveLength(2);
  });

  it("joins two outlets' same news about no one in particular only when the titles are close", () => {
    const stories = cluster([
      item({ source: "espn", topic: "offcourt", title: "NBA board of governors approves Europe league plan" }),
      item({
        source: "realgm",
        topic: "offcourt",
        title: "Board of governors approves NBA Europe league plan",
        publishedAt: at(1),
      }),
      item({
        source: "realgm",
        topic: "offcourt",
        title: "League office fines Knicks over tampering",
        publishedAt: at(1),
      }),
    ]);
    expect(stories.map((s) => s.items.length).sort()).toEqual([1, 2]);
  });
});

import { describe, expect, it } from "vitest";
import type { NewsItem, Story } from "@/features/brief/model";
import { moveReport, movesForPrep, MOVE_SOURCES } from "@/features/brief/moves";

const WEIGHT: Record<string, number> = { espn: 5, "espn-transactions": 5, athletic: 5, hoopsrumors: 4, yahoo: 1 };
const outlets = { weight: (s: string) => WEIGHT[s] ?? 1, name: (s: string) => s.toUpperCase() };

let n = 0;
const item = (over: Partial<NewsItem>): NewsItem => ({
  id: `i${++n}`,
  source: "yahoo",
  kind: "news",
  topic: "trade",
  title: "t",
  publishedAt: `2026-12-29T18:${String(10 + n).padStart(2, "0")}:00Z`,
  players: ["6583"],
  teams: ["9", "27"],
  ...over,
});
const story = (itemRows: NewsItem[], over: Partial<Story> = {}): Story & { itemRows: NewsItem[] } => ({
  id: itemRows[0].id,
  topic: "trade",
  status: "report",
  headlineId: itemRows[0].id,
  players: ["6583"],
  teams: ["9", "27"],
  firstAt: itemRows[0].publishedAt,
  lastAt: itemRows.at(-1)!.publishedAt,
  firstReporter: "Shams Charania",
  outlets: new Set(itemRows.map((i) => i.source)).size,
  score: 20,
  heat: {},
  items: itemRows.map((i) => i.id),
  itemRows,
  ...over,
});

describe("moveReport", () => {
  it("passes on who broke it and what the heaviest outlets wrote, ESPN's story text first-hand", () => {
    const rows = [
      item({ source: "yahoo", reporter: "Shams Charania", summary: "Yahoo's take." }),
      item({ source: "hoopsrumors", reporter: "Shams Charania", summary: "Reports Shams Charania of ESPN." }),
      item({ source: "espn", title: "Sources: Warriors land Davis", body: "Full\n\nstory   text.", summary: "Dek" }),
      item({ source: "athletic", paywalled: true, summary: "The Athletic's dek." }),
      item({ source: "yahoo", summary: "Another Yahoo item." }),
    ];
    const m = moveReport(story(rows, { headlineId: rows[2].id }), outlets);
    expect(m).toMatchObject({
      label: { kind: "insider", by: "Shams Charania" },
      reporter: "Shams Charania",
      headline: "Sources: Warriors land Davis",
      outlets: 4,
    });
    // One item an outlet, in time order; ESPN's text, the paywalled dek only.
    expect(m.sources.map((s) => [s.outlet, s.text])).toEqual([
      ["YAHOO", "Yahoo's take."],
      ["HOOPSRUMORS", "Reports Shams Charania of ESPN."],
      ["ESPN", "Full story text."],
      ["ATHLETIC", "The Athletic's dek."],
    ]);
  });

  it("puts ESPN's record in with its notes, and keeps a few outlets at most", () => {
    const rows = [
      ...["a", "b", "c", "d", "e", "f", "g"].map((source) => item({ source, summary: source })),
      item({
        source: "espn-transactions",
        kind: "transaction",
        title: "Traded F Draymond Green to Washington.",
        body: JSON.stringify([{ date: "2026-12-30", teamId: "9", note: "Traded F Draymond Green to Washington." }]),
      }),
    ];
    const m = moveReport(story(rows, { status: "official" }), outlets);
    expect(m.label).toEqual({ kind: "official" });
    expect(m.sources).toHaveLength(MOVE_SOURCES);
    expect(m.sources.find((s) => s.transaction)?.text).toBe("Traded F Draymond Green to Washington.");
  });
});

describe("movesForPrep", () => {
  const report = (id: string, over: Partial<Story>) => moveReport(story([item({ id })], over), outlets);
  it("puts trades first, the surer first, and leaves out a rumor only one outlet has", () => {
    const moves = [
      report("signing", { topic: "signing", status: "official" }),
      report("rumor", { firstReporter: undefined }),
      report("stein", { firstReporter: "Marc Stein" }),
      report("shams", {}),
      report("official", { status: "official", firstReporter: undefined }),
    ];
    expect(movesForPrep(moves).map((m) => m.id)).toEqual(["official", "shams", "stein", "signing"]);
  });
});

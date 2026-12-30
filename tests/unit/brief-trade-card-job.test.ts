import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NewsItem, Story } from "@/features/brief/model";
import type { Writer } from "@/features/brief/store";
import { EMPTY_CARDS } from "@/features/brief/trade-card";

const NOW = new Date("2026-12-29T22:00:00Z");
const item: NewsItem = {
  id: "hr:1",
  source: "hoopsrumors",
  kind: "news",
  topic: "trade",
  title: "Wizards To Trade Anthony Davis To Warriors",
  summary: "The Wizards are trading Anthony Davis to Golden State, reports Shams Charania of ESPN.",
  publishedAt: "2026-12-29T18:25:00Z",
  reporter: "Shams Charania",
  players: ["6583"],
  teams: ["27", "9"],
};
const story: Story & { itemRows: NewsItem[] } = {
  id: "ad",
  topic: "trade",
  status: "report",
  headlineId: "hr:1",
  players: ["6583"],
  teams: ["27", "9"],
  firstAt: "2026-12-29T18:25:00Z",
  lastAt: "2026-12-29T21:00:00Z",
  firstReporter: "Shams Charania",
  outlets: 5,
  score: 20,
  heat: {},
  items: ["hr:1"],
  itemRows: [item],
};
const text = {
  summary: "勇士换来戴维斯。",
  grades: [
    { team: "9", grade: "B+", reason: "冲击季后赛。" },
    { team: "27", grade: "B", reason: "换来远期首轮。" },
  ],
  risk: "伤病。",
};

const generateContent = vi.fn(async () => ({ text: JSON.stringify({ zh: text, en: text }), modelVersion: "m" }));
const setState = vi.fn(async () => {});

async function load(busy: () => Promise<string | undefined>) {
  vi.resetModules();
  vi.doMock("@/features/schedule/live", () => ({ liveBusyUntil: busy }));
  vi.doMock("@/lib/gemini/client", () => ({ geminiClient: () => ({ models: { generateContent } }) }));
  vi.doMock("@/features/brief/store", () => ({ setState }));
  vi.doMock("@/features/salaries/api", () => ({
    capStanding: async () => undefined,
    currentContract: () => undefined,
  }));
  return (await import("@/features/brief/trade-card-job")).writeTradeCard;
}

const write = async (busy: () => Promise<string | undefined>) =>
  (await load(busy))({} as Writer, [story], EMPTY_CARDS, () => 60, "2026-12-29", NOW);

describe("the trade card during a live window", () => {
  beforeEach(() => {
    generateContent.mockClear();
    setState.mockClear();
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("waits, asking Gemini nothing and marking the trade neither done nor failed", async () => {
    expect(await write(async () => "2026-12-30T06:00:00.000Z")).toBe(false);
    expect(generateContent).not.toHaveBeenCalled();
    expect(setState).not.toHaveBeenCalled();
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining("waits for the live window"));
  });

  it("is written by the first run after the window", async () => {
    expect(await write(async () => undefined)).toBe(true);
    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(setState).toHaveBeenCalledWith(
      expect.anything(),
      "trade-cards",
      expect.objectContaining({ cards: [expect.objectContaining({ storyId: "ad" })] }),
    );
  });

  it("goes ahead when the window can't be read", async () => {
    expect(
      await write(async () => {
        throw new Error("live_busy_until failed");
      }),
    ).toBe(true);
    expect(generateContent).toHaveBeenCalledTimes(1);
  });
});

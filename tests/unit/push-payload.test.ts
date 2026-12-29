import { describe, expect, it } from "vitest";
import type { StoryView } from "@/features/brief/api";
import { breakingPayload, morningPayload, storyUrl, testPayload } from "@/features/push/payload";

const view = (over: Partial<StoryView>): StoryView => ({
  id: "https://www.hoopsrumors.com/?p=1",
  topic: "other",
  report: false,
  headline: "Headline",
  source: { name: "Hoops Rumors" },
  sources: [{ name: "Hoops Rumors" }],
  players: [],
  mine: false,
  lastAt: "2026-12-28T12:00:00Z",
  ...over,
});

const derozan = view({
  id: "txn:2026-12-28:1m6uxrh",
  topic: "release",
  headline: "DeMar DeRozan, Nuggets agree to part ways: Sources",
  source: { name: "The Athletic" },
  credit: "Shams Charania",
  structured: { pieces: [{ text: "掘金裁掉后卫" }, { player: { id: "3978", name: "德玛尔·德罗赞" } }, { text: "。" }] },
});
const curry = view({
  id: "injury:3975:2026-12-28T20:00:00.000Z",
  topic: "injury",
  headline: "Warriors' Stephen Curry to have MRI on hyperextended knee",
  source: { name: "ESPN" },
  credit: "ESPN",
  players: [{ id: "3975", name: "斯蒂芬·库里" }],
  structured: {
    injury: {
      player: { id: "3975", name: "斯蒂芬·库里" },
      team: "勇士",
      teamId: "9",
      part: "膝盖",
      to: "每日观察",
    },
  },
});

describe("morningPayload", () => {
  it("lists the top stories, in Chinese where ESPN's records have them, and opens Today", () => {
    const p = morningPayload([derozan, curry, view({ headline: "Knicks extend Towns" })], "zh", "2026-12-29");
    expect(p.title).toBe("今日简报 · 12月29日");
    expect(p.body.split("\n")).toEqual([
      "• 掘金裁掉后卫德玛尔·德罗赞。",
      "• 斯蒂芬·库里 勇士 · 膝盖 · 未列入 → 每日观察",
      "• Knicks extend Towns",
    ]);
    expect(p).toMatchObject({ url: "/zh", tag: "morning:2026-12-29" });
  });

  it("keeps the English headlines in English", () => {
    const p = morningPayload([derozan], "en", "2026-12-29");
    expect(p.title).toBe("Your brief · Dec 29");
    expect(p.body).toBe("• DeMar DeRozan, Nuggets agree to part ways: Sources");
  });
});

describe("breakingPayload", () => {
  it("says an official move in Chinese, credits who has it and opens the story on News", () => {
    const p = breakingPayload({ category: "moves" }, { ...derozan, topic: "signing" }, "zh");
    expect(p).toEqual({
      title: "官方：签约",
      body: "掘金裁掉后卫德玛尔·德罗赞。\n来源：Shams Charania",
      url: "/zh/news#story-txn_2026-12-28_1m6uxrh",
      tag: "story:txn:2026-12-28:1m6uxrh",
    });
  });

  it("names the injured player and his new status", () => {
    const p = breakingPayload({ category: "injuries" }, curry, "zh");
    expect(p.title).toBe("伤病：斯蒂芬·库里");
    expect(p.body).toBe("勇士 · 膝盖 · 未列入 → 每日观察\n来源：ESPN");
  });

  it("credits a scoop to the insider, with the outlet that passed it on", () => {
    const p = breakingPayload(
      { category: "scoops" },
      view({ headline: "Bulls open to trading Zach LaVine", credit: "Shams Charania" }),
      "en",
    );
    expect(p.title).toBe("Shams Charania reports");
    expect(p.body).toBe("Bulls open to trading Zach LaVine\nVia Hoops Rumors");
  });

  it("shortens a long line", () => {
    const p = breakingPayload({ category: "scoops" }, view({ headline: "x".repeat(400), credit: "Marc Stein" }), "en");
    expect(p.body.split("\n")[0]).toHaveLength(160);
    expect(p.body.split("\n")[0].endsWith("…")).toBe(true);
  });
});

describe("storyUrl and testPayload", () => {
  it("opens a story on News at its anchor", () => {
    expect(storyUrl("en", "https://www.hoopsrumors.com/?p=503441")).toBe(
      "/en/news#story-https___www_hoopsrumors_com__p_503441",
    );
  });

  it("has a test notification in both languages", () => {
    expect(testPayload("zh").url).toBe("/zh");
    expect(testPayload("en").title).toBe("Notifications are on");
  });
});

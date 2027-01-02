import { describe, expect, it } from "vitest";
import {
  DIGEST_GAP_MS,
  type DigestEntry,
  digestPrompt,
  digestStories,
  isDigestDue,
  numbersIn,
  readDigest,
  readDigestState,
} from "@/features/brief/digest";
import type { NewsItem } from "@/features/brief/model";
import type { NameEntry } from "@/features/brief/translate";

const NOW = Date.UTC(2026, 11, 30, 9);
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();

const curry: NameEntry = { en: "Stephen Curry", zh: "斯蒂芬·库里", enShort: "Curry", zhShort: "库里" };
const lakers: NameEntry = { en: "Lakers", zh: "湖人", enShort: "Lakers", zhShort: "湖人" };

const entries: DigestEntry[] = [
  {
    storyId: "s1",
    headlineId: "h1",
    texts: [{ title: "Luka Doncic drops 40 as Lakers beat Rockets 131-113", summary: "He had 10 assists." }],
    names: [lakers],
  },
  {
    storyId: "s2",
    headlineId: "h2",
    texts: [{ title: "Warriors' Stephen Curry to have MRI on knee" }],
    names: [curry],
  },
  { storyId: "s3", headlineId: "h3", texts: [{ title: "Sixers rule out Jaylen Brown vs. Kings" }], names: [] },
];

describe("readDigest", () => {
  it("keeps good bullets, one a story, in the answer's order", () => {
    const bullets = readDigest(
      {
        bullets: [
          { story: "2", zh: "库里将接受膝盖核磁共振检查，勇士等待结果。", en: "Curry will have an MRI on his knee." },
          {
            story: "1",
            zh: "东契奇砍下40分10助攻，湖人131比113胜火箭。",
            en: "Doncic scored 40 as the Lakers won 131-113.",
          },
          { story: "1", zh: "湖人再胜。", en: "The Lakers won again." },
          { story: "3", zh: "76人对阵国王排除杰伦·布朗。", en: "The 76ers ruled out Jaylen Brown against the Kings." },
        ],
      },
      entries,
    );
    expect(bullets.map((b) => b.storyId)).toEqual(["s2", "s1", "s3"]);
    expect(bullets[1]).toEqual({
      storyId: "s1",
      zh: "东契奇砍下40分10助攻，湖人131比113胜火箭。",
      en: "Doncic scored 40 as the Lakers won 131-113.",
    });
  });

  it("puts in the site's names for those left in English before checking", () => {
    const seen: number[] = [];
    const bullets = readDigest(
      { bullets: [{ story: "3", zh: "76人对阵国王排除 Jaylen Brown。", en: "The 76ers ruled out Jaylen Brown." }] },
      entries,
      (zh, i) => {
        seen.push(i);
        return zh.replace(" Jaylen Brown", "杰伦·布朗");
      },
    );
    expect(seen).toEqual([2]);
    expect(bullets).toEqual([
      { storyId: "s3", zh: "76人对阵国王排除杰伦·布朗。", en: "The 76ers ruled out Jaylen Brown." },
    ]);
  });

  it("drops a bullet with a number its story doesn't have, in either language", () => {
    const bullets = readDigest(
      {
        bullets: [
          { story: "1", zh: "东契奇砍下41分，湖人取胜。", en: "Doncic scored 40." },
          { story: "1", zh: "东契奇砍下40分，湖人取胜。", en: "Doncic scored 40, his 3rd straight 40-point game." },
          { story: "2", zh: "库里将缺席2周。", en: "Curry will miss two weeks." },
        ],
      },
      entries,
    );
    expect(bullets).toEqual([]);
  });

  it("drops a name the site doesn't use, no Chinese, too long, or an unknown story", () => {
    const bullets = readDigest(
      {
        bullets: [
          { story: "2", zh: "柯瑞将接受膝盖核磁共振检查。", en: "Curry will have an MRI." },
          { story: "3", zh: "Jaylen Brown out", en: "Brown is out." },
          { story: "1", zh: "湖人".repeat(50), en: "The Lakers won." },
          { story: "9", zh: "无此新闻。", en: "No such story." },
        ],
      },
      entries,
    );
    expect(bullets).toEqual([]);
    expect(readDigest(undefined, entries)).toEqual([]);
    expect(readDigest({ bullets: "no" }, entries)).toEqual([]);
  });
});

describe("numbersIn", () => {
  it("reads numbers as written, and not the 76ers'", () => {
    expect(numbersIn("131-113, $62.5M, 第3节, 1,200")).toEqual(["131", "113", "62.5", "3", "1200"]);
    expect(numbersIn("76人 and the 76ers")).toEqual([]);
  });
});

describe("isDigestDue", () => {
  const top = [
    { storyId: "a", headlineId: "a1" },
    { storyId: "b", headlineId: "b1" },
    { storyId: "c", headlineId: "c1" },
  ];
  const digest = (at: string, from = top) => ({ at, model: "m", bullets: [{ storyId: "a", zh: "甲", en: "A" }], from });
  const long = ago(2);

  it("writes the first one, and not again while the top stories hold", () => {
    expect(isDigestDue(top, {}, NOW)).toBe(true);
    expect(isDigestDue(top, { digest: digest(long), lastCallAt: long }, NOW)).toBe(false);
    expect(isDigestDue(top.slice(0, 1), {}, NOW)).toBe(false);
  });

  it("writes again for a new first story, or two new stories or headlines, at most hourly", () => {
    const newTop = [{ storyId: "z", headlineId: "z1" }, ...top.slice(1)];
    expect(isDigestDue(newTop, { digest: digest(long), lastCallAt: long }, NOW)).toBe(true);
    const twoNew = [top[0], { storyId: "b", headlineId: "b2" }, { storyId: "y", headlineId: "y1" }];
    expect(isDigestDue(twoNew, { digest: digest(long), lastCallAt: long }, NOW)).toBe(true);
    const oneNew = [top[0], top[1], { storyId: "y", headlineId: "y1" }];
    expect(isDigestDue(oneNew, { digest: digest(long), lastCallAt: long }, NOW)).toBe(false);
    const recent = new Date(NOW - DIGEST_GAP_MS / 2).toISOString();
    expect(isDigestDue(newTop, { digest: digest(recent), lastCallAt: recent }, NOW)).toBe(false);
  });

  it("follows any change once six hours old, never while out of quota", () => {
    const oneNew = [top[0], top[1], { storyId: "y", headlineId: "y1" }];
    expect(isDigestDue(oneNew, { digest: digest(ago(7)), lastCallAt: ago(7) }, NOW)).toBe(true);
    expect(isDigestDue(top, { retryAt: new Date(NOW + 60_000).toISOString() }, NOW)).toBe(false);
  });
});

describe("digestStories and digestPrompt", () => {
  const item = (id: string): NewsItem => ({
    id,
    source: "espn",
    kind: "news",
    topic: "trade",
    title: id,
    publishedAt: ago(1),
    players: [],
    teams: [],
  });
  const story = (id: string, score: number, lastAt = ago(1)) => ({
    id,
    score,
    teams: [],
    lastAt,
    firstAt: ago(2),
    topic: "trade" as const,
    outlets: 2,
    headlineId: id,
    itemRows: [item(id)],
  });

  it("takes the page's top five that moved in two days", () => {
    const list = [1, 2, 3, 4, 5, 6].map((n) => story(`s${n}`, n * 10)).concat(story("old", 999, ago(49)));
    expect(digestStories(list, NOW).map((s) => s.id)).toEqual(["s6", "s5", "s4", "s3", "s2"]);
  });

  it("gives the glossary once and every story a key with its items", () => {
    const prompt = digestPrompt([entries[1], { ...entries[1], storyId: "s4" }]);
    expect(prompt.match(/Stephen Curry = 斯蒂芬·库里/g)).toHaveLength(1);
    expect(prompt).toContain('"key": "2"');
    expect(prompt).toContain("Warriors' Stephen Curry to have MRI on knee");
  });
});

describe("readDigestState", () => {
  it("reads what was stored, whatever it is", () => {
    expect(readDigestState(undefined)).toEqual({ digest: undefined, lastCallAt: undefined, retryAt: undefined });
    const state = readDigestState({
      lastCallAt: ago(1),
      digest: {
        at: ago(1),
        model: "m",
        bullets: [{ storyId: "a", zh: "甲", en: "A" }, { storyId: 3 }],
        from: [{ storyId: "a", headlineId: "a1" }],
      },
    });
    expect(state.digest?.bullets).toEqual([{ storyId: "a", zh: "甲", en: "A" }]);
    expect(state.digest?.from).toEqual([{ storyId: "a", headlineId: "a1" }]);
  });
});

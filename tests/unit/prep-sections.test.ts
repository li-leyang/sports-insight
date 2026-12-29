import { describe, expect, it } from "vitest";
import { chineseCharacters, normalizeUrl, plainText, splitPrep } from "@/features/prep/sections";

const prep = `好的，下面是稿件。

# 赛前深度研究简报

## 伤病报告与出战状态
- 某某预计出战 [ESPN](https://www.espn.com/nba/story/_/id/1?utm_source=x)。

# 赛前单边独白

## 1:00 版本
**开场钩子 · 约 20 秒**
今晚这场球，看点就一个字，快。

## 2:00 版本
**开场钩子 · 约 30 秒**
两边都爱跑。

# 赛前采访问题

## 主队跟队记者
1. How's he feeling?
   意图：伤病内幕。
`;

describe("splitting a prep", () => {
  it("finds the brief, each monologue version and the questions, dropping any preamble", () => {
    const s = splitPrep(prep);
    expect(s.brief).toMatch(/^## 伤病报告与出战状态/);
    expect(s.brief).not.toContain("下面是稿件");
    expect(s.monologue?.versions.map((v) => v.title)).toEqual(["1:00 版本", "2:00 版本"]);
    expect(s.monologue?.versions[1].body).toBe("**开场钩子 · 约 30 秒**\n两边都爱跑。");
    expect(s.questions).toMatch(/^## 主队跟队记者\n1\. How's he feeling\?/);
    expect(s.extra).toBeUndefined();
  });

  it("works while the prep is still being written", () => {
    expect(splitPrep("# 赛前深度研究简报\n\n## 伤").brief).toBe("## 伤");
    const half = splitPrep(`${prep.split("# 赛前采访问题")[0]}# 赛前采`);
    expect(half.monologue?.versions).toHaveLength(2);
    // A heading still being typed falls back to its place in the order.
    expect(half.questions).toBe("");
    expect(splitPrep("还没开始").brief).toBeUndefined();
  });

  it("keeps headings worded differently in order, and anything extra", () => {
    const s = splitPrep("# 研究简报\nA\n# 独白\n## 2:30 版本\nB\n# 采访问题\nC\n# 附录\nD");
    expect([s.brief, s.monologue?.versions[0].body, s.questions]).toEqual(["A", "B", "C"]);
    expect(s.extra).toBe("# 附录\n\nD");
  });

  it("ignores # lines inside code", () => {
    expect(splitPrep("# 赛前深度研究简报\n```\n# not a heading\n```").brief).toContain("# not a heading");
  });
});

describe("plain text for copying", () => {
  it("drops Markdown marks and writes links out", () => {
    expect(plainText("## 伤病\n- **某某** 预计出战 [ESPN](https://espn.com/a)。\n* 二\n> 引语")).toBe(
      "伤病\n- 某某 预计出战 ESPN (https://espn.com/a)。\n- 二\n引语",
    );
    expect(plainText("1. *Why* now?\n   意图：`x`")).toBe("1. Why now?\n   意图：x");
    expect(plainText("[https://a.com](https://a.com)\n\n\n\n---\nend")).toBe("https://a.com\n\nend");
  });

  it("counts a version's Chinese characters, not its marks", () => {
    expect(chineseCharacters("**开场钩子 · 约 20 秒**\n今晚这场球，看点")).toBe(13);
  });
});

describe("comparing links", () => {
  it("ignores www, a trailing slash, the fragment and tracking parameters", () => {
    expect(normalizeUrl("https://www.ESPN.com/nba/story/_/id/1/?utm_source=x#top")).toBe("espn.com/nba/story/_/id/1");
    expect(normalizeUrl("https://espn.com/nba/story/_/id/1?page=2")).toBe("espn.com/nba/story/_/id/1?page=2");
    expect(normalizeUrl("not a url")).toBe("not a url");
  });
});

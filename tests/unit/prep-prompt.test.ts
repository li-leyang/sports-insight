import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_INPUT, type PrepInput } from "@/features/prep/inputs";
import { buildUserMessage, HEADINGS, monologueInstruction, systemPrompt, type Research } from "@/features/prep/prompt";

const MODES: Research[] = ["claude", "google", "none"];
const SYSTEM_PROMPT = systemPrompt("claude");

const game = {
  home: { name: "Los Angeles Lakers", zh: "洛杉矶湖人" },
  away: { name: "Houston Rockets", zh: "休斯顿火箭" },
  tipOff: "美东时间 2026年12月29日周二 22:30（北京时间 2026年12月30日周三 11:30）",
};
const now = new Date("2026-12-29T20:05:00Z");
const message = (input: Partial<PrepInput> = {}) =>
  buildUserMessage(game, { ...DEFAULT_INPUT, ...input }, "# 本站数据\n- 总战绩 20-10", now);

describe("prep system prompt", () => {
  it("carries the template's rules: first-hand notes first, two sources, no invented links, plain spoken Chinese", () => {
    for (const rule of [
      "最高优先级信源",
      "至少两个独立可靠来源",
      "严禁编造数据、引语或链接",
      "值得注意的是",
      "200 到 240 个中文字",
      "开场钩子（最大看点）",
      "5 个自然、地道、口语化的英文问题",
      "信息截止时间",
      "stats.nba.com",
      "Spotrac",
    ]) {
      expect(SYSTEM_PROMPT).toContain(rule);
    }
  });

  it("fixes the three headings the page splits by, in every research mode", () => {
    for (const mode of MODES)
      for (const heading of Object.values(HEADINGS)) expect(systemPrompt(mode)).toContain(`# ${heading}`);
  });

  it("is the same on every run, so it is cached", () => {
    for (const mode of MODES) expect(systemPrompt(mode)).not.toMatch(/\d{4}年|美东时间 \d/);
  });

  it("has no em dash", () => {
    for (const mode of MODES) expect(systemPrompt(mode)).not.toContain("\u2014");
  });

  it("keeps the writing rules whatever the model can research with", () => {
    for (const mode of MODES) {
      const prompt = systemPrompt(mode);
      for (const rule of ["最高优先级信源", "严禁编造数据、引语或链接", "值得注意的是", "200 到 240 个中文字"])
        expect(prompt).toContain(rule);
    }
  });

  it("analyzes recent trades from the site's sources: Shams's word is not a rumor, and no invented numbers", () => {
    for (const mode of MODES) {
      const prompt = systemPrompt(mode);
      for (const rule of [
        "近期交易分析",
        "ESPN 官方交易记录常常滞后",
        "视为已经达成，不是传闻",
        "尚待官方确认",
        "**交易内容**（事实）",
        "**交易评级**（观点）",
        "**动机与目的**",
        "奢侈税和土豪线",
        "**核心风险**（观点）",
        "严禁编造数字",
        "待确认",
        "**交易影响 · 约 N 秒**",
        "至少有一题问这笔交易",
      ])
        expect(prompt, `${mode}: ${rule}`).toContain(rule);
    }
    // Without the web, the outlets' words in the site's data are the only reports it may quote.
    expect(systemPrompt("none")).toContain("只能引用 <site_data> 原文里出现的记者报道和观点");
  });

  it("names the tools it has: Claude's web search and fetch, or Google Search", () => {
    expect(systemPrompt("claude")).toContain("web_search 或 web_fetch");
    expect(systemPrompt("google")).toContain("Google 搜索");
    expect(systemPrompt("google")).not.toContain("web_fetch");
  });

  it("without web search, keeps to the site's data and her notes, and not the model's memory", () => {
    const prompt = systemPrompt("none");
    expect(prompt).toContain("这次没有联网检索");
    expect(prompt).toContain("不要使用你记忆里的球员名单");
    expect(prompt).toContain("只能使用 <site_data> 里给出的网址");
    expect(prompt).not.toContain("检索要求");
    const text = buildUserMessage(game, DEFAULT_INPUT, "- 数据", now, "none");
    expect(text).not.toContain("检索核实");
    expect(text).toContain("完全依靠本站数据");
  });
});

describe("prep user message", () => {
  it("fills the template's input parameters from the game and the form", () => {
    const text = message({ tone: "courtside", toneNote: "轻快", interviewees: ["homeBeat", "fans"] });
    expect(text).toContain("- 对阵双方：洛杉矶湖人（主队，Los Angeles Lakers）vs 休斯顿火箭（客队，Houston Rockets）");
    expect(text).toContain(`- 比赛时间：${game.tipOff}`);
    expect(text).toContain("信息截止时间）：美东时间 2026年12月29日 15:05（北京时间 2026年12月30日 04:05）");
    expect(text).toContain("- 播报场景/语气：场边轻松预热；轻快");
    expect(text).toContain("主队跟队记者（Home Team Beat Reporter）、现场球迷（Fans）（只写这些类型，每类 5 题）");
    expect(text).not.toContain("客队跟队记者");
  });

  it("asks for one timed version, or every minute with 30-second modules", () => {
    expect(message({ length: "2:30" })).toContain(
      "独白目标时长：2:30。只输出 2:30 这一个版本，总字数约 500 到 600 字。",
    );
    const all = monologueInstruction("all");
    expect(all).toContain("1:00（约 200 到 240 字）、2:00（约 400 到 480 字）");
    expect(all).toContain("5:00（约 1000 到 1200 字）");
    expect(all).toContain("【+30 秒扩展模块】");
    expect(message({ length: "all" })).toContain("独白目标时长：全部 1-5 分钟");
  });

  it("wraps her notes and the site's data as data, and says when there are no notes", () => {
    const text = message({ notes: "训练时主力中锋全程参与" });
    expect(text).toContain("<first_hand_notes>\n训练时主力中锋全程参与\n</first_hand_notes>");
    expect(text).toContain("<site_data>\n# 本站数据\n- 总战绩 20-10\n</site_data>");
    expect(message({ notes: "" })).toContain("这次没有一手补充信息");
  });

  it("follows the producer's template, which is the product spec", () => {
    // The template's sections, in its order.
    const order = [
      "一手补充信息处理规则",
      "事实核查与信源规则",
      "第一部分：赛前深度研究简报",
      "第二部分 A",
      "第二部分 B",
    ];
    const at = order.map((s) => SYSTEM_PROMPT.indexOf(s));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    // And the banned phrases of its "no AI voice" rule, all of them.
    const template = readFileSync("src/features/prep/prompt.ts", "utf8");
    for (const phrase of ["毋庸置疑", "总而言之", "让我们拭目以待", "堪称", "书写新篇章"])
      expect(template).toContain(phrase);
  });
});

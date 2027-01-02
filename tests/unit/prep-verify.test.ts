import { readFileSync } from "node:fs";
import type { AddressInfo, Server } from "node:net";
import { GoogleGenAI } from "@google/genai";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkModels, CHECK_DEFAULTS } from "@/features/prep/provider";
import { WEB_CHECKS_PER_DAY } from "@/features/prep/quota";
import { claimMarks } from "@/features/prep/verify/claim-marks";
import {
  applyCorrections,
  MAX_WEB_CLAIMS,
  readClaims,
  webClaims,
  type FoundClaim,
} from "@/features/prep/verify/claims";
import { checkPrep } from "@/features/prep/verify/run";
import { readWebLines, safeSuggestions, searchPrompt } from "@/features/prep/verify/search";
import { readVerification, tally, type Verification } from "@/features/prep/verify/types";
import { askWithGoogleSearch, GroundedError, isLiveModel } from "@/lib/gemini/grounded";
// A plain JavaScript helper, shared with the end-to-end tests.
import { startMock } from "../e2e/mock-ai.mjs";

/**
 * The prep's fact check: reading the claims and the grounded answer, marking the claims in the text, the
 * grounded call over the Live API and REST against the stand-in API (tests/e2e/mock-ai.mjs, never Gemini
 * itself), and the whole check with its cache and its fallbacks.
 */
let server: Server;
let base = "";

beforeAll(async () => {
  server = await startMock(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const ai = () => new GoogleGenAI({ apiKey: "test", httpOptions: { baseUrl: base, retryOptions: { attempts: 1 } } });

const PREP = [
  "# 赛前深度研究简报",
  "",
  "- 主队近 10 场 7 胜 3 负，进攻效率排进联盟前五；核心后卫最近五场场均 28.6 分。",
  "- 官方伤病报告暂无新增。",
  "- 现场更新：中锋全程参加了投篮热身",
  "- 两队三分出手都排在联盟前列。",
  "- 主队替补前锋周四过生日，**球迷准备了应援**。",
  "",
  "# 赛前单边独白",
  "",
  "## 2:30 版本",
  "主队最近五场赢了四场。",
].join("\n");

const claim = (c: Partial<FoundClaim> & { quote: string }) => ({
  section: "brief",
  kind: "web",
  data: "absent",
  ...c,
});

describe("reading the claims", () => {
  it("keeps only quotes that are in the prep, once each, numbered in the prep's order", () => {
    const claims = readClaims(
      {
        claims: [
          claim({ quote: "官方伤病报告暂无新增" }),
          claim({ quote: "主队近 10 场 7 胜 3 负", kind: "data", data: "match", basis: " 近 10 场战绩 " }),
          claim({ quote: "一句稿子里没有的话" }),
          claim({ quote: "官方伤病报告暂无新增" }),
          // Bold in the prep: found once the marks are collapsed.
          claim({ quote: "主队替补前锋周四过生日，球迷准备了应援" }),
          claim({ quote: "主队最近五场赢了四场", section: "monologue" }),
        ],
      },
      PREP,
    );
    expect(claims.map((c) => [c.id, c.quote])).toEqual([
      ["c1", "主队近 10 场 7 胜 3 负"],
      ["c2", "官方伤病报告暂无新增"],
      ["c3", "主队替补前锋周四过生日，球迷准备了应援"],
      ["c4", "主队最近五场赢了四场"],
    ]);
    expect(claims[0].basis).toBe("近 10 场战绩");
    expect(claims[3].section).toBe("monologue");
  });

  it("reads nothing from an answer that isn't the schema", () => {
    expect(readClaims(undefined, PREP)).toEqual([]);
    expect(readClaims({ claims: [{ quote: "主队近 10 场 7 胜 3 负" }] }, PREP)).toEqual([]);
  });

  it("a web claim never counts as matching the data, and only a conflict keeps a correction", () => {
    const [web, match] = readClaims(
      {
        claims: [
          claim({ quote: "官方伤病报告暂无新增", data: "match" }),
          claim({ quote: "两队三分出手都排在联盟前列", kind: "data", data: "match", correction: "x" }),
        ],
      },
      PREP,
    );
    expect(web.data).toBe("absent");
    expect(match.correction).toBeUndefined();
  });

  it("corrects a data conflict in the prep where its words occur exactly once", () => {
    const claims = readClaims(
      {
        claims: [
          claim({
            quote: "核心后卫最近五场场均 28.6 分",
            kind: "data",
            data: "conflict",
            correction: "核心后卫最近五场场均 27.1 分",
          }),
          // Twice in the prep ("主队" is everywhere): not corrected, only marked.
          claim({ quote: "主队", kind: "data", data: "conflict", correction: "客队" }),
        ],
      },
      PREP,
    );
    const { content, fixed } = applyCorrections(PREP, claims);
    expect(content).toContain("核心后卫最近五场场均 27.1 分。");
    expect(content).not.toContain("28.6");
    expect([...fixed]).toEqual([claims.find((c) => c.quote.startsWith("核心"))!.id]);
    expect(content.replace("27.1", "28.6")).toBe(PREP);
  });

  it("sends only what the data can't settle to the web, at most a few", () => {
    const many = Array.from(
      { length: 12 },
      (_, i) => ({ ...claim({ quote: `q${i}` }), id: `c${i + 1}` }) as FoundClaim,
    );
    many[0] = { ...many[0], kind: "data", data: "match" };
    const sent = webClaims(many);
    expect(sent).toHaveLength(MAX_WEB_CLAIMS);
    expect(sent[0].id).toBe("c2");
  });
});

describe("reading the grounded answer", () => {
  const answer = (
    text: string,
    supports: { text?: string; startByte?: number; endByte?: number; pages: number[] }[] = [],
  ) => ({
    text,
    pages: [
      { uri: "https://www.espn.com/nba/story/1", title: "espn.com" },
      { uri: "https://www.nba.com/news/2", title: "nba.com" },
    ],
    supports,
  });

  it("reads a verdict per claim, in Chinese or English, with the brackets the transcript keeps or drops", () => {
    const lines = readWebLines(
      answer(
        [
          "[c1] 已核实：据 NBA 官网（2027年1月2日）。",
          "",
          "【c2】未核实：查不到。",
          "c3: contradicted: ESPN says otherwise.",
          "[c4] 有冲突：ESPN 说法不同。",
          "[c9] 已核实：没问过这一条。",
          "[c1] 未核实：重复的一行。",
          "好的，以上就是核实结果。",
        ].join("\n"),
      ),
      ["c1", "c2", "c3", "c4"],
    );
    expect(lines.map((l) => [l.id, l.status, l.text])).toEqual([
      ["c1", "verified", "已核实：据 NBA 官网（2027年1月2日）。"],
      ["c2", "unverified", "未核实：查不到。"],
      ["c3", "conflict", "contradicted: ESPN says otherwise."],
      ["c4", "conflict", "有冲突：ESPN 说法不同。"],
    ]);
  });

  it("ties each line to the pages its grounding supports, by the segments' UTF-8 bytes", () => {
    const first = "[c1] 已核实：据 ESPN。";
    const second = "[c2] 有冲突：NBA 官网说法不同。";
    const start2 = Buffer.byteLength(first) + 1;
    const lines = readWebLines(
      answer(`${first}\n${second}`, [
        { startByte: 0, endByte: Buffer.byteLength(first), pages: [0] },
        { startByte: start2, endByte: start2 + Buffer.byteLength(second), pages: [1, 0] },
      ]),
      ["c1", "c2"],
    );
    expect(lines[0].sources.map((s) => s.url)).toEqual(["https://www.espn.com/nba/story/1"]);
    expect(lines[1].sources.map((s) => s.url)).toEqual([
      "https://www.nba.com/news/2",
      "https://www.espn.com/nba/story/1",
    ]);
  });

  it("asks one line per claim, with today's date", () => {
    const { user, system } = searchPrompt(
      [{ ...claim({ quote: "官方伤病报告暂无新增" }), id: "c3" } as FoundClaim],
      "2027-01-02",
    );
    expect(user).toContain("今天是 2027-01-02");
    expect(user).toContain("[c3] 官方伤病报告暂无新增");
    expect(system).toContain("[编号] 结论：说明");
  });

  it("shows Google's Search Suggestions only when they can't run script", () => {
    const html =
      '<style>.chip{}</style><div class="container"><a class="chip" href="https://www.google.com/search?q=x">x</a></div>';
    expect(safeSuggestions(html)).toBe(html);
    expect(safeSuggestions(`${html}<script>alert(1)</script>`)).toBeUndefined();
    expect(safeSuggestions('<img src=x onerror="alert(1)">')).toBeUndefined();
    expect(safeSuggestions('<a href="javascript:alert(1)">x</a>')).toBeUndefined();
    expect(safeSuggestions(undefined)).toBeUndefined();
  });
});

describe("marking the claims in the text", () => {
  type Node = {
    type: string;
    value?: string;
    tagName?: string;
    properties?: Record<string, unknown>;
    children?: Node[];
  };
  const text = (value: string): Node => ({ type: "text", value });
  const el = (tagName: string, children: Node[]): Node => ({ type: "element", tagName, properties: {}, children });
  const run = (tree: Node, claims: { id: string; quote: string }[]) => {
    (claimMarks(claims)() as (t: Node) => void)(tree);
    return tree;
  };

  it("wraps the first place each claim appears, several in one text, not in links", () => {
    const tree = run(
      {
        type: "root",
        children: [el("p", [text("甲说了乙，乙又说了丙。")]), el("a", [text("丙")]), el("p", [text("丙")])],
      },
      [
        { id: "c2", quote: "乙又说了丙" },
        { id: "c1", quote: "甲说了乙" },
        { id: "c3", quote: "丙" },
      ],
    );
    const [p1, link, p2] = tree.children!;
    expect(
      p1.children!.map((n) =>
        n.tagName === "mark" ? `[${n.properties!.dataClaim}:${n.children![0].value}]` : n.value,
      ),
    ).toEqual(["[c1:甲说了乙]", "，", "[c2:乙又说了丙]", "。"]);
    expect(link.children![0].type).toBe("text");
    expect(p2.children![0].tagName).toBe("mark");
  });
});

describe("the grounded call", () => {
  const ask = (model: string, prompt: string) =>
    askWithGoogleSearch(ai(), { model, system: "核实", prompt, signal: AbortSignal.timeout(10_000) });

  it("tells Live models from the rest", () => {
    expect(isLiveModel("gemini-live-1")).toBe(true);
    expect(isLiveModel("gemini-4-live")).toBe(true);
    expect(isLiveModel("gemini-3.5-flash-lite")).toBe(false);
    expect(isLiveModel("gemini-deliver-2")).toBe(false);
  });

  it("over the Live API: the transcript, the searches and Google's Search Suggestions", async () => {
    const answer = await ask(
      "gemini-live-1",
      "请用 Google 搜索逐条核实：\n[c3] 官方伤病报告暂无新增\n[c4] 两队三分出手都排在联盟前列",
    );
    expect(answer.text).toBe(
      "[c3] 已核实：据 NBA 官网（2027年1月2日）和 ESPN 报道属实。\n\n[c4] 未核实：没有找到可靠的公开报道。",
    );
    expect(answer.queries).toEqual(["E2E 伤病报告 今晚", "E2E 首发阵容"]);
    expect(answer.suggestionsHtml).toContain('class="chip"');
    expect(answer.pages).toEqual([]);
    expect(answer.usage?.totalTokenCount).toBe(1900);
    // It asked for speech with its transcript, and Google Search.
    const sent = (await (
      await fetch(`${base}/requests?contains=${encodeURIComponent("[c3] 官方伤病报告暂无新增")}`)
    ).json()) as {
      api: string;
      body: {
        setup: {
          model: string;
          generationConfig: { responseModalities: string[] };
          tools: object[];
          outputAudioTranscription: object;
        };
      };
    };
    expect(sent.api).toBe("gemini-live");
    expect(sent.body.setup.model).toBe("models/gemini-live-1");
    expect(sent.body.setup.generationConfig.responseModalities).toEqual(["AUDIO"]);
    expect(sent.body.setup.outputAudioTranscription).toEqual({});
    expect(sent.body.setup.tools).toEqual([{ googleSearch: {} }]);
  });

  it("over the Live API: a session closed for quota, or dropped", async () => {
    await expect(ask("gemini-live-1", "[c3] E2E_SEARCH_QUOTA")).rejects.toMatchObject({ kind: "quota" });
    await expect(ask("gemini-live-1", "[c3] E2E_SEARCH_FAIL")).rejects.toBeInstanceOf(GroundedError);
  });

  it("over REST: the pages and which lines they support", async () => {
    const answer = await ask("gemini-3.5-flash-lite", "请用 Google 搜索逐条核实：\n[c1] 一\n[c2] 二");
    expect(answer.text.split("\n")).toHaveLength(2);
    expect(answer.pages.map((p) => p.title)).toEqual(["espn.com", "nba.com"]);
    const lines = readWebLines(answer, ["c1", "c2"]);
    expect(lines[0].sources[0].url).toContain("/grounding-api-redirect/preview");
    expect(lines[1].sources[0].url).toContain("/grounding-api-redirect/injuries");
    await expect(
      ask("gemini-3.5-flash-lite", "请用 Google 搜索逐条核实：\n[c1] E2E_SEARCH_QUOTA"),
    ).rejects.toMatchObject({
      kind: "quota",
    });
  });
});

/** A stand-in for the Supabase client: records saves, and counts the web checks like the migration does. */
function fakeSupabase({ left = 5 } = {}) {
  const saved: { verification?: Verification; content?: string }[] = [];
  const calls: string[] = [];
  let remaining = left;
  const client = {
    from: () => ({
      update: (row: { verification?: Verification; content?: string }) => ({
        eq: async () => {
          saved.push(row);
          return { error: null };
        },
      }),
    }),
    rpc: (name: string, args: Record<string, string>) => {
      calls.push(name === "finish_prep_web_check" ? `${name}:${args.result}` : name);
      const single = async () => {
        if (name !== "start_prep_web_check") return { data: true, error: null };
        if (remaining <= 0)
          return { data: { check_id: null, day_left: 0, retry_at: "2027-01-03T08:00:00.000Z" }, error: null };
        remaining--;
        return { data: { check_id: "check-1", day_left: remaining, retry_at: null }, error: null };
      };
      return Object.assign(single(), { single });
    },
  };
  return { client: client as never, saved, calls };
}

describe("the whole check", () => {
  const MOCK_PREP = [
    "# 赛前深度研究简报",
    "- 主队近 10 场 7 胜 3 负，进攻效率排进联盟前五；核心后卫最近五场场均 28.6 分，三分命中率四成以上。",
    "- 官方伤病报告暂无新增。",
    "- 现场更新：中锋全程参加了投篮热身",
    "1. **外线火力**：两队三分出手都排在联盟前列。",
    "- 主队替补前锋周四过生日，主场球迷准备了应援。",
    "# 赛前单边独白",
    "主队最近五场赢了四场。",
  ].join("\n");
  const options = (
    supabase: never,
    prep: { content: string; verification?: Verification },
    search = "gemini-live-1",
  ) => ({
    supabase,
    prep: { id: "p1", ...prep },
    siteData: "# 本站数据\n- 主队近 10 场：7-3",
    dataUrl: "https://www.espn.com/nba/game/_/gameId/401",
    models: { check: ["gemini-3.5-flash-lite"], search },
    deadline: Date.now() + 200_000,
    emit: () => {},
    ai: ai(),
    now: () => new Date("2027-01-02T20:00:00Z"),
  });

  it("checks against the data, corrects a conflict, checks the rest on Google, and saves it", async () => {
    const { client, saved, calls } = fakeSupabase();
    const phases: string[] = [];
    const result = await checkPrep({
      ...options(client, { content: MOCK_PREP }),
      emit: (e) => phases.push(e.type === "check" ? e.phase : e.type),
    });
    const v = result.verification;
    expect(phases).toEqual(["data", "search"]);
    expect(v.state).toBe("done");
    expect(result.content).toContain("核心后卫最近五场场均 27.1 分");
    expect(v.claims.map((c) => [c.n, c.status, c.by])).toEqual([
      [1, "verified", "data"],
      [2, "conflict", "data"],
      [3, "verified", "web"],
      [4, "unverified", "web"],
      [5, "conflict", "web"],
      [6, "verified", "web"],
      [7, "unverified", "web"],
    ]);
    expect(v.claims[1]).toMatchObject({
      quote: "核心后卫最近五场场均 27.1 分",
      original: "核心后卫最近五场场均 28.6 分",
    });
    expect(v.claims[6].section).toBe("monologue");
    expect(v.web?.model).toBe("gemini-live-1");
    expect(v.web?.lines).toHaveLength(5);
    expect(v.web?.suggestionsHtml).toContain("google.com/search");
    expect(tally(v.claims)).toEqual({ verified: 3, unverified: 2, conflict: 2 });
    expect(calls).toEqual(["start_prep_web_check", "finish_prep_web_check:done"]);
    // Saved with the corrected text, and readable back.
    expect(saved.at(-1)?.content).toBe(result.content);
    expect(readVerification(JSON.parse(JSON.stringify(saved.at(-1)?.verification)))).toEqual(v);

    // The same prep and data again: answered from the saved check, no model asked.
    const again = fakeSupabase();
    const phases2: string[] = [];
    const cached = await checkPrep({
      ...options(again.client, { content: result.content, verification: v }),
      emit: (e) => phases2.push(e.type),
    });
    expect(cached.verification).toBe(v);
    expect(phases2).toEqual([]);
    expect(again.calls).toEqual([]);
    expect(again.saved).toEqual([]);
  });

  it("with the day's web checks used up, checks against the data only and says so", async () => {
    const { client, calls } = fakeSupabase({ left: 0 });
    const { verification: v } = await checkPrep(options(client, { content: MOCK_PREP }));
    expect(v.state).toBe("offline");
    expect(v.offline).toBe("limit");
    expect(v.retryAt).toBe("2027-01-03T08:00:00.000Z");
    expect(v.web).toBeUndefined();
    expect(v.claims.filter((c) => c.by === "none")).toHaveLength(5);
    expect(v.claims.filter((c) => c.by === "data")).toHaveLength(2);
    expect(calls).toEqual(["start_prep_web_check"]);
  });

  it("when Google turns the search away for quota, records it and falls back", async () => {
    const { client, calls } = fakeSupabase();
    const content = MOCK_PREP.replace("中锋全程参加了投篮热身", "E2E_SEARCH_QUOTA 中锋");
    const { verification: v } = await checkPrep(options(client, { content }));
    expect(v).toMatchObject({ state: "offline", offline: "quota" });
    expect(calls).toEqual(["start_prep_web_check", "finish_prep_web_check:quota"]);
  });

  it("with the search off, or no time left, checks against the data only", async () => {
    const off = await checkPrep(options(fakeSupabase().client, { content: MOCK_PREP }, ""));
    expect(off.verification.offline).toBe("off");
    const late = await checkPrep({
      ...options(fakeSupabase().client, { content: MOCK_PREP }),
      deadline: Date.now() + 10_000,
    });
    expect(late.verification.offline).toBe("time");
  });

  it("when the claims model is busy, says so and keeps the last good check", async () => {
    const content = `${MOCK_PREP}\nE2E_CHECK_BUSY`;
    const first = await checkPrep(options(fakeSupabase().client, { content }));
    expect(first.verification).toMatchObject({ state: "failed", error: "busy" });
    const good = { version: 1, state: "done", startedAt: "x", claims: [] } as Verification;
    const kept = await checkPrep(options(fakeSupabase().client, { content, verification: good }));
    expect(kept.verification).toBe(good);
    expect(kept.error).toBe("busy");
  });
});

describe("the check's models and limit", () => {
  it("are the free ones by default, and settings", () => {
    expect(checkModels({})).toBeUndefined();
    expect(checkModels({ GEMINI_API_KEY: "g" })).toEqual({ check: [...CHECK_DEFAULTS.check], search: "gemini-live-1" });
    expect(checkModels({ GEMINI_API_KEY: "g", PREP_CHECK_MODELS: " a, b ,a", PREP_SEARCH_MODEL: "none" })).toEqual({
      check: ["a", "b"],
      search: undefined,
    });
    expect(checkModels({ GEMINI_API_KEY: "g", PREP_SEARCH_MODEL: "gemini-helium" })?.search).toBe("gemini-helium");
  });

  it("the daily limit is the migration's", () => {
    const sql = readFileSync("supabase/migrations/0035_prep_web_check.sql", "utf8");
    expect(sql).toContain(`day_left := greatest(0, ${WEB_CHECKS_PER_DAY} - used);`);
  });
});

// A stand-in for the model APIs pregame prep uses, for the tests: the app's real SDK code talks to it through
// ANTHROPIC_BASE_URL and GEMINI_BASE_URL, so no test ever calls (or pays for, or uses the free quota of) the
// real APIs.
//
// Claude: POST /v1/messages streams a prep the way the API does (server-sent events, with a web search, its
// results, citations and text in small pieces).
// Gemini: POST /v1/models/<model>:streamGenerateContent streams one the way the Gemini API does. Like the
// free tier, a request with Google Search is refused for quota (unless the prompt contains E2E_SEARCH_OK,
// when it is answered with grounding metadata whose links are redirects this server follows); a prompt with
// E2E_FREE_QUOTA is refused for the daily free quota, and one with E2E_BUSY is answered "busy" (503).
// Post-game (src/features/postgame): POST /v1beta/models/<model>:generateContent answers a question request
// with a set per player in its <players> block and per team in its <team_sets>, and a recording with a
// transcript; a streamed request with numbered paragraphs gets them back "translated", one to one
// (E2E_COUNT_MISMATCH drops one, E2E_FREE_QUOTA is refused for the daily free quota).
// The prep's fact check (src/features/prep/verify): a generateContent request with <prep> and <site_data> gets
// the prep's claims held against the data (one matches, one contradicts it, the rest need the web); a Live API
// session (WebSocket, /ws/...BidiGenerateContent) with Google Search answers each claim in its prompt, in turn
// 已核实, 未核实, 有冲突, as a transcript with Search Suggestions, the way Gemini Live 1 does on the free tier
// (E2E_SEARCH_QUOTA in a claim closes it for quota, E2E_SEARCH_FAIL drops it); a generateContent request with
// Google Search and the same prompt answers the same, with pages and supports, the way a paid project does.
// GET /espn/summary?event=<id> stands in for ESPN's live game (ESPN_LIVE_BASE_URL): a game a test scripted with
// PUT /_test/live/<id> (the summary JSON as the body), else ESPN's own.
// GET /espn/athletes/<id>/<stats|gamelog>[?season=<end year>] stands in for ESPN's player numbers
// (ESPN_ATHLETES_BASE_URL): a made-up player a test scripted with PUT /_test/athlete/<id> (body:
// { stats, gamelog: { current, "<end year>": ... } }), else ESPN's own for everyone else. PUT /_test/athlete-delay/<id>
// (body: { ms }) makes a real player's career numbers (/stats) that much slower to come, as ESPN's are on a bad day;
// DELETE undoes it. GET /_test/athletes-read?ids=<id>,<id> says which of those players' career numbers it has
// passed on so far (which the app has, then, in its cache: a delay on them would go unseen).
// Weather (OPEN_METEO_FORECAST_URL, OPEN_METEO_GEOCODE_URL, NWS_ALERTS_URL): GET /open-meteo/forecast,
// /open-meteo/geocode and /nws/alerts stand in for Open-Meteo and the National Weather Service. "E2E Snowfield",
// a made-up town, has heavy snow the day after tomorrow, a big swing in temperature the day after, and a Winter
// Storm Warning over both (dates from today, in its time zone). Every other place has the same fair forecast
// (FAIR: sunny, 21° / 9°, in the zone its longitude puts it in) and no alerts, so no test depends on the live
// services' weather or on their being up. Place names are looked up in PLACES, the ones the tests use, and any
// other is unknown (no results), so no test waits on Open-Meteo's real lookup either.
// GET /requests?contains=<text> returns the latest request (to either API) whose prompt contains the text, for
// the tests to check what the app sent (tests run side by side, so each marks its own); with &count, how many.
//
// Run: node tests/e2e/mock-ai.mjs (port from MOCK_AI_PORT, default 3298), or import startMock for unit tests.
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { WebSocketServer } from "ws";

const SEARCH_URL = "https://www.espn.com/nba/story/_/id/1/e2e-pregame-preview";
const FETCH_URL = "https://www.nba.com/news/e2e-injury-report";

const WHO = {
  主队跟队记者: "主队跟队记者",
  客队跟队记者: "客队跟队记者",
  中立记者: "中立记者",
  现场球迷: "现场球迷",
};

function monologue(length) {
  return [
    `## ${length} 版本`,
    "",
    "**开场钩子 · 约 20 秒**",
    "今晚这场球，看点就一个字，快。两边都爱跑，谁先掉速谁就输。主队最近五场赢了四场，客队连着两个客场都没守住第四节。",
    "",
    "**伤病与首发 · 约 40 秒**",
    "先说人员。主队首发不变，昨天投篮热身全程参与的主力中锋，今晚确定出战。替补席回来一个老面孔，伤愈复出，教练说会限制在 20 分钟以内。",
    "客队这边，后场核心还是赛前决定，跟队记者的说法是热身之后再看。",
    "",
    "**核心对位 · 约 50 秒**",
    "真正决定比赛的是内线。主队中锋最近五场场均快 15 个篮板，二次进攻打得特别凶。客队要是守不住篮板，就只能靠三分去追。",
    "另一组看外线，客队头号射手最近手感发烫，主队大概率会换上最好的外线防守人贴身盯防。",
    "",
    "**【+30 秒扩展模块】球迷氛围 · 约 30 秒**",
    "球馆今晚满座，开场前半小时就已经很吵了。主队这个主场最近八场赢了七场，球迷是真的能把对手的节奏带乱。",
    "",
    "**干净收尾 · 约 10 秒**",
    "好，球员入场，我们马上开球。",
  ].join("\n");
}

function prep(user, links = "claude") {
  const gamePage = user.match(/ESPN 比赛页：(\S+)/)?.[1] ?? "https://www.espn.com/nba/";
  // Claude links what it read; Gemini with Google Search names the outlet; without search, only the site's page.
  const cite = (label, url) =>
    links === "claude" ? ` [${label}](${url})` : links === "google" ? `（${label}）` : ` [ESPN](${gamePage})`;
  const all = user.includes("独白目标时长：全部");
  const length = all ? null : (user.match(/独白目标时长：(\d:\d\d)/)?.[1] ?? "2:30");
  const types = Object.keys(WHO).filter((k) => user.split("受访对象类型：")[1]?.split("\n")[0]?.includes(k));
  const notes = user.match(/<first_hand_notes>\n([\s\S]*?)\n<\/first_hand_notes>/)?.[1];
  // The site's data lists a recent move (src/features/prep/grounding.ts): analyze the first one, as the prompt asks.
  const move = user.match(/### 1\. (\S+) · (.+?) · 首次报道 (\S+)\n- 涉及球队：(.+)\n- 标题：(.+)/);
  return [
    "# 赛前深度研究简报",
    "",
    "## 近期状态与球员表现",
    `- 主队近 10 场 7 胜 3 负，进攻效率排进联盟前五；核心后卫最近五场场均 28.6 分，三分命中率四成以上${cite("ESPN", SEARCH_URL)}。`,
    "- 客队近期客场 1 胜 4 负，第四节净效率明显下滑，替补得分是联盟后段。",
    "",
    ...(move
      ? [
          "## 近期交易分析",
          "",
          `### ${move[4]}的${move[1]}（${move[2].replace(/（.*$/, "")}）`,
          `1. **交易内容**（事实）：${move[5]}（${move[2].replace(/（.*$/, "")}，${move[3]}）。选秀权保护条款：待确认。`,
          "2. **交易评级**（观点）：两队各 B，理由是各取所需。",
          "3. **动机与目的**（观点）：一方冲击季后赛，一方为下赛季腾出薪资空间。",
          "4. **核心风险**（观点）：新援磨合需要时间；伤病史。",
          "5. **对本场的影响**：新援能否出战以官方为准。",
          "",
        ]
      : []),
    "## 伤病报告与出战状态",
    `- 主队核心赛前投篮热身正常，预计出战${cite("ESPN", SEARCH_URL)}。`,
    `- 官方伤病报告暂无新增${cite("NBA", FETCH_URL)}。`,
    notes ? `- 现场更新：${notes}` : "- 暂无一手补充信息。",
    "- 客队后场核心：**赛前决定（GTD）**，待确认。",
    "",
    "## 核心看点与关键对位",
    "1. **外线火力**：两队三分出手都排在联盟前列。",
    "2. 篮板保护决定转换机会。",
    "",
    "| 项目 | 主队 | 客队 |",
    "| --- | --- | --- |",
    "| 近 10 场 | 7-3 | 4-6 |",
    "| 场均得分 | 117.3 | 112.8 |",
    "",
    "## 场外信息与氛围",
    "- 主队替补前锋周四过生日，主场球迷准备了应援。",
    "",
    "## 信源与截止时间",
    links === "claude" ? `- [ESPN 赛前前瞻](${SEARCH_URL})` : `- [ESPN 比赛页](${gamePage})`,
    "- [一个没检索到的链接](https://example.com/made-up-link)",
    "- 信息截止：美东时间 赛前",
    "",
    "# 赛前单边独白",
    "",
    ...(all ? ["1:00", "2:00", "3:00", "4:00", "5:00"].map(monologue) : [monologue(length)]).flatMap((m) => [m, ""]),
    "# 赛前采访问题",
    "",
    ...types.flatMap((t) => [
      `## ${WHO[t]}`,
      "",
      ...[1, 2, 3, 4, 5].flatMap((n) =>
        move && n === 1
          ? [`${n}. How does the new trade change the rotation tonight? (${t} ${n})`, `   意图：了解交易对轮换的影响。`]
          : [
              `${n}. What's the mood in the locker room after the last game? (${t} ${n})`,
              `   意图：了解球队士气 ${n}。`,
            ],
      ),
      "",
    ]),
  ].join("\n");
}

const sse = (res, type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function streamClaude(res, body) {
  const user = typeof body.messages?.[0]?.content === "string" ? body.messages[0].content : "";
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", "request-id": "req_e2e" });
  sse(res, "message_start", {
    message: {
      id: "msg_e2e",
      type: "message",
      role: "assistant",
      model: body.model,
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 1200, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 900 },
    },
  });
  let index = 0;
  // A web search and its results.
  sse(res, "content_block_start", {
    index,
    content_block: { type: "server_tool_use", id: "srvtoolu_e2e1", name: "web_search", input: {} },
  });
  sse(res, "content_block_delta", {
    index,
    delta: { type: "input_json_delta", partial_json: JSON.stringify({ query: "e2e injury report tonight" }) },
  });
  sse(res, "content_block_stop", { index });
  index++;
  sse(res, "content_block_start", {
    index,
    content_block: {
      type: "web_search_tool_result",
      tool_use_id: "srvtoolu_e2e1",
      content: [
        { type: "web_search_result", url: SEARCH_URL, title: "E2E preview", encrypted_content: "e2e", page_age: null },
      ],
    },
  });
  sse(res, "content_block_stop", { index });
  index++;
  // A page read.
  sse(res, "content_block_start", {
    index,
    content_block: { type: "server_tool_use", id: "srvtoolu_e2e2", name: "web_fetch", input: {} },
  });
  sse(res, "content_block_delta", {
    index,
    delta: { type: "input_json_delta", partial_json: JSON.stringify({ url: FETCH_URL }) },
  });
  sse(res, "content_block_stop", { index });
  index++;
  sse(res, "content_block_start", {
    index,
    content_block: {
      type: "web_fetch_tool_result",
      tool_use_id: "srvtoolu_e2e2",
      content: {
        type: "web_fetch_result",
        url: FETCH_URL,
        retrieved_at: null,
        content: {
          type: "document",
          title: "E2E injury report",
          citations: null,
          source: { type: "text", media_type: "text/plain", data: "No new injuries." },
        },
      },
    },
  });
  sse(res, "content_block_stop", { index });
  index++;
  await sleep(300);
  // The prep, a few characters at a time, with a citation.
  sse(res, "content_block_start", { index, content_block: { type: "text", text: "", citations: null } });
  sse(res, "content_block_delta", {
    index,
    delta: {
      type: "citations_delta",
      citation: {
        type: "web_search_result_location",
        url: SEARCH_URL,
        title: "E2E preview",
        cited_text: "expected to play",
        encrypted_index: "e2e",
      },
    },
  });
  const text = prep(user);
  for (let i = 0; i < text.length; i += 24) {
    sse(res, "content_block_delta", { index, delta: { type: "text_delta", text: text.slice(i, i + 24) } });
    if (i % 480 === 0) await sleep(25);
  }
  sse(res, "content_block_stop", { index });
  sse(res, "message_delta", {
    delta: { stop_reason: "end_turn", stop_sequence: null },
    usage: { output_tokens: Math.ceil(text.length / 2) },
  });
  sse(res, "message_stop", {});
  res.end();
}

const geminiText = (body) => body.contents?.[0]?.parts?.map((p) => p.text ?? "").join("") ?? "";

function geminiError(res, code, status, message, details = []) {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: { code, status, message, details } }));
}

async function streamGemini(res, body, model, base) {
  const user = geminiText(body);
  const search = (body.tools ?? []).some((t) => t.googleSearch);
  if (user.includes("E2E_BUSY")) {
    return geminiError(res, 503, "UNAVAILABLE", "This model is currently experiencing high demand.");
  }
  if (user.includes("E2E_FREE_QUOTA")) {
    return geminiError(res, 429, "RESOURCE_EXHAUSTED", "You exceeded your current quota.", [
      {
        "@type": "type.googleapis.com/google.rpc.QuotaFailure",
        violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }],
      },
      { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "41s" },
    ]);
  }
  if (search && !user.includes("E2E_SEARCH_OK")) {
    // The free tier has no Google Search grounding for current models: it answers as if the quota were 0.
    return geminiError(res, 429, "RESOURCE_EXHAUSTED", "You exceeded your current quota.", [
      { "@type": "type.googleapis.com/google.rpc.Help" },
    ]);
  }
  res.writeHead(200, { "content-type": "text/event-stream" });
  const send = (chunk) => res.write(`data: ${JSON.stringify({ modelVersion: model, ...chunk })}\r\n\r\n`);
  const part = (p) => ({ candidates: [{ content: { role: "model", parts: [p] }, index: 0 }] });
  // A thought summary, which is not part of the prep.
  send(part({ text: "Planning the brief.", thought: true }));
  await sleep(150);
  const text = prep(user, search ? "google" : "none");
  for (let i = 0; i < text.length; i += 40) {
    send(part({ text: text.slice(i, i + 40) }));
    if (i % 800 === 0) await sleep(25);
  }
  const grounding = search
    ? {
        webSearchQueries: ["e2e injury report tonight", "e2e starting lineup"],
        groundingChunks: [
          { web: { uri: `${base}/grounding-api-redirect/preview`, title: "espn.com" } },
          { web: { uri: `${base}/grounding-api-redirect/injuries`, title: "nba.com" } },
        ],
        groundingSupports: [
          { segment: { startIndex: 0, endIndex: 10, text: "x" }, groundingChunkIndices: [1] },
          { segment: { startIndex: 10, endIndex: 20, text: "y" }, groundingChunkIndices: [0, 1] },
        ],
      }
    : undefined;
  send({
    candidates: [
      {
        content: { role: "model", parts: [{ text: "" }] },
        finishReason: "STOP",
        index: 0,
        groundingMetadata: grounding,
      },
    ],
    usageMetadata: { promptTokenCount: 1500, candidatesTokenCount: Math.ceil(text.length / 2), totalTokenCount: 4000 },
  });
  res.end();
}

/**
 * The post-game questions, both teams in one answer: a set per player in the prompt's <players> block (keyed by
 * his id and team), then one per team in <team_sets>. Questions in English, angles in Chinese.
 */
function postgameAnswer(user) {
  const block = (tag) => user.split(`<${tag}>`)[1]?.split(`</${tag}>`)[0] ?? "";
  const players = [...block("players").matchAll(/- id (\d+): (.+), ([A-Z]{2,4})$/gm)];
  const teams = [...block("team_sets").matchAll(/- ([A-Z]{2,4}): (.+)$/gm)];
  const note = user.match(/<sideline_notes>\n- \[[^\]]*\] (.+)/)?.[1];
  const moment = user.match(/Moment: (.+)\./)?.[1] ?? "";
  // A note with E2E_TEAM_VOICE: question 2 speaks as the team ("our"), until the app asks for the set again.
  const teamVoice = note?.includes("E2E_TEAM_VOICE") && !user.includes("Write these sets again");
  // With it too, in every answer: question 4 has the reporter's own "we saw", which is not the team's voice.
  const reporterWe = note?.includes("E2E_TEAM_VOICE");
  const set = (who) =>
    [1, 2, 3, 4, 5, 6].map((n) => ({
      question:
        n === 1 && note
          ? `${who}, I saw this from the sideline: ${note.slice(0, 80)}. What was going on?`
          : n === 2 && teamVoice
            ? `${who}, how did our defense hold on at ${moment.slice(0, 60)}?`
            : n === 4 && reporterWe
              ? `We saw ${who} attack the rim at ${moment.slice(0, 60)}: was that the plan?`
              : `${who}, question ${n} at ${moment.slice(0, 60)}: what was going through your mind?`,
      intent: n === 1 && note ? "用场边笔记切入。" : `角度 ${n}：这个时刻和比赛走势。`,
    }));
  return {
    sets: [
      ...players.map(([, id, name, team]) => ({ scenario: "player", team, playerId: id, questions: set(name) })),
      ...teams.map(([, team, name]) => ({ scenario: "team", team, playerId: "", questions: set(name).slice(0, 5) })),
    ],
  };
}

/** A "translation" of numbered paragraphs, one to one: each paragraph's words marked as Chinese. */
function translation(user) {
  const paragraphs = [...user.matchAll(/\[\[(\d+)\]\] (.+)/g)].map((m) => [Number(m[1]), m[2]]);
  const kept = user.includes("E2E_COUNT_MISMATCH") ? paragraphs.slice(0, -1) : paragraphs;
  return kept.map(([n, en]) => `[[${n}]] 译文${n}：${en}`).join("\n\n");
}

/** The day's free quota ran out, as the Gemini API says it. */
const freeQuotaGone = (res) =>
  geminiError(res, 429, "RESOURCE_EXHAUSTED", "You exceeded your current quota.", [
    {
      "@type": "type.googleapis.com/google.rpc.QuotaFailure",
      violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }],
    },
  ]);

/**
 * The fact check's claims in a prep (its first step): the claims the stand-in prep always has, held against the
 * site's data as the real model would (one agrees, one contradicts it and is corrected, the rest need the web),
 * plus her notes, which only she knows.
 */
function checkClaims(user) {
  const prep = user.split("<prep>\n")[1]?.split("\n</prep>")[0] ?? "";
  const notes = prep.match(/- 现场更新：(.+)/)?.[1];
  const claims = [
    { section: "brief", quote: "主队近 10 场 7 胜 3 负", kind: "data", data: "match", basis: "主队近 10 场战绩" },
    {
      section: "brief",
      quote: "核心后卫最近五场场均 28.6 分",
      kind: "data",
      data: "conflict",
      correction: "核心后卫最近五场场均 27.1 分",
      basis: "主队后卫近 5 场场均得分",
    },
    { section: "brief", quote: "官方伤病报告暂无新增", kind: "web", data: "absent" },
    ...(notes ? [{ section: "brief", quote: notes, kind: "web", data: "absent" }] : []),
    { section: "brief", quote: "两队三分出手都排在联盟前列", kind: "web", data: "absent" },
    { section: "brief", quote: "主队替补前锋周四过生日", kind: "web", data: "absent" },
    { section: "monologue", quote: "主队最近五场赢了四场", kind: "web", data: "absent" },
    // Not in the prep: the app must drop it.
    { section: "brief", quote: "一句稿子里没有的话", kind: "web", data: "absent" },
  ];
  return { claims: claims.filter((c) => c.quote === "一句稿子里没有的话" || prep.includes(c.quote)) };
}

const VERDICTS = [
  ["已核实", "据 NBA 官网（2027年1月2日）和 ESPN 报道属实。"],
  ["未核实", "没有找到可靠的公开报道。"],
  ["有冲突", "ESPN（2027年1月1日）的说法不同。"],
];

/** The grounded answer to the fact check's second step: one line per claim asked about. */
function webAnswer(user) {
  const asked = [...user.matchAll(/^\[(c\d+)\] (.+)$/gm)];
  const lines = asked.map(([, id], i) => `[${id}] ${VERDICTS[i % 3][0]}：${VERDICTS[i % 3][1]}`);
  const queries = ["E2E 伤病报告 今晚", "E2E 首发阵容"];
  return { lines, queries, failing: asked.find(([, , q]) => /E2E_SEARCH_(QUOTA|FAIL)/.test(q))?.[2] };
}

/** Search Suggestions as Google sends them: their own styles, a logo and a chip per search, no script. */
function suggestions(queries) {
  const chips = queries
    .map(
      (q) =>
        `<a class="chip" href="https://www.google.com/search?q=${encodeURIComponent(q)}&client=app-vertex-grounding">${q}</a>`,
    )
    .join("\n");
  return `<style>
.container { align-items: center; border-radius: 8px; display: flex; font-family: Google Sans, Roboto, sans-serif; font-size: 14px; line-height: 20px; padding: 8px 12px; }
.chip { display: inline-block; border: solid 1px; border-radius: 16px; min-width: 14px; padding: 5px 16px; text-align: center; user-select: none; margin: 0 8px; }
.carousel { overflow: auto; scrollbar-width: none; white-space: nowrap; margin-right: -12px; }
.headline { display: flex; margin-right: 4px; }
@media (prefers-color-scheme: light) { .container { background-color: #fafafa; box-shadow: 0 0 0 1px #0000000f; } .chip { background-color: #ffffff; border-color: #d2d2d2; color: #5e5e5e; text-decoration: none; } }
@media (prefers-color-scheme: dark) { .container { background-color: #1f1f1f; box-shadow: 0 0 0 1px #ffffff26; } .chip { background-color: #2c2c2c; border-color: #3c4043; color: #fff; text-decoration: none; } }
</style>
<div class="container">
  <div class="headline"><svg width="18" height="18" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><circle cx="24" cy="24" r="20" fill="#4285F4"/></svg></div>
  <div class="carousel">
${chips}
  </div>
</div>`;
}

/** The fact check's Google Search step on a model that answers REST (a paid project): pages and supports too. */
function groundedGenerate(res, user, model, base) {
  const { lines, queries, failing } = webAnswer(user);
  if (failing?.includes("E2E_SEARCH_QUOTA")) return freeQuotaGone(res);
  const text = lines.join("\n");
  let at = 0;
  const supports = lines.map((line, i) => {
    const start = at;
    at += Buffer.byteLength(line) + 1;
    return {
      segment: { startIndex: start, endIndex: start + Buffer.byteLength(line), text: line },
      groundingChunkIndices: [i % 2],
    };
  });
  res.writeHead(200, { "content-type": "application/json" });
  res.end(
    JSON.stringify({
      modelVersion: model,
      candidates: [
        {
          content: { role: "model", parts: [{ text }] },
          finishReason: "STOP",
          index: 0,
          groundingMetadata: {
            webSearchQueries: queries,
            searchEntryPoint: { renderedContent: suggestions(queries) },
            groundingChunks: [
              { web: { uri: `${base}/grounding-api-redirect/preview`, title: "espn.com" } },
              { web: { uri: `${base}/grounding-api-redirect/injuries`, title: "nba.com" } },
            ],
            groundingSupports: supports,
          },
        },
      ],
      usageMetadata: { promptTokenCount: 600, candidatesTokenCount: 300, totalTokenCount: 900 },
    }),
  );
}

/**
 * A Live API session as Gemini Live 1 holds one: setup, then one turn answered in speech (a few bytes of silence
 * here) with its transcript in pieces, then the grounding (queries and Search Suggestions, no pages), then the
 * turn's end.
 */
function liveSession(ws, requests, url) {
  let setup;
  ws.on("message", async (data) => {
    const message = JSON.parse(data.toString());
    if (message.setup) {
      setup = message.setup;
      ws.send(JSON.stringify({ setupComplete: {} }));
      return;
    }
    const user = message.clientContent?.turns?.[0]?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!user) return;
    requests.push({ api: "gemini-live", url, body: { setup, clientContent: message.clientContent }, prompt: user });
    if (requests.length > 50) requests.shift();
    const { lines, queries, failing } = webAnswer(user);
    await sleep(400);
    if (failing?.includes("E2E_SEARCH_QUOTA")) {
      return ws.close(1011, "You exceeded your current quota, please check your plan and billing details.");
    }
    if (failing) return ws.terminate();
    const send = (m) => ws.send(JSON.stringify(m));
    for (const line of lines) {
      for (let i = 0; i < line.length; i += 8) {
        send({ serverContent: { outputTranscription: { text: line.slice(i, i + 8) } } });
        send({
          serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: "AAAA" } }] } },
        });
        await sleep(10);
      }
      send({ serverContent: { outputTranscription: { text: "\n\n" } } });
    }
    send({
      serverContent: {
        groundingMetadata: { searchEntryPoint: { renderedContent: suggestions(queries) }, webSearchQueries: queries },
      },
    });
    send({ serverContent: { generationComplete: true } });
    send({
      serverContent: { turnComplete: true },
      usageMetadata: {
        promptTokenCount: 200,
        responseTokenCount: 500,
        totalTokenCount: 1900,
        thoughtsTokenCount: 1200,
      },
    });
  });
}

async function generateGemini(res, body, model, base) {
  const user = geminiText(body);
  if ((body.tools ?? []).some((t) => t.googleSearch) && user.includes("请用 Google 搜索逐条核实")) {
    return groundedGenerate(res, user, model, base);
  }
  if (user.includes("<prep>") && user.includes("<site_data>")) {
    if (user.includes("E2E_CHECK_BUSY")) {
      return geminiError(res, 503, "UNAVAILABLE", "This model is currently experiencing high demand.");
    }
    await sleep(300);
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(
      JSON.stringify({
        modelVersion: model,
        candidates: [
          {
            content: { role: "model", parts: [{ text: JSON.stringify(checkClaims(user)) }] },
            finishReason: "STOP",
            index: 0,
          },
        ],
      }),
    );
  }
  if (user.includes("E2E_BUSY")) {
    return geminiError(res, 503, "UNAVAILABLE", "This model is currently experiencing high demand.");
  }
  if (user.includes("E2E_FREE_QUOTA")) return freeQuotaGone(res);
  const audio = body.contents?.[0]?.parts?.some((p) => p.inlineData);
  // Long enough to see the page say it is writing.
  await sleep(audio ? 300 : 900);
  const text = audio
    ? "Um, yeah, it was a big win for us tonight.\n\nYou know, the guys stepped up when it mattered, man."
    : JSON.stringify(postgameAnswer(user));
  res.writeHead(200, { "content-type": "application/json" });
  res.end(
    JSON.stringify({
      modelVersion: model,
      candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP", index: 0 }],
      usageMetadata: { promptTokenCount: 4000, candidatesTokenCount: 1300, totalTokenCount: 5300 },
    }),
  );
}

async function streamTranslation(res, body, model) {
  if (geminiText(body).includes("E2E_FREE_QUOTA")) return freeQuotaGone(res);
  const text = translation(geminiText(body));
  res.writeHead(200, { "content-type": "text/event-stream" });
  const send = (chunk) => res.write(`data: ${JSON.stringify({ modelVersion: model, ...chunk })}\r\n\r\n`);
  for (let i = 0; i < text.length; i += 12) {
    send({ candidates: [{ content: { role: "model", parts: [{ text: text.slice(i, i + 12) }] }, index: 0 }] });
    await sleep(15);
  }
  send({ candidates: [{ content: { role: "model", parts: [{ text: "" }] }, finishReason: "STOP", index: 0 }] });
  res.end();
}

const ESPN_SUMMARY = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary";
const ESPN_ATHLETES = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes";

const REDIRECTS = { preview: SEARCH_URL, injuries: FETCH_URL };

/** The made-up town the weather tests plan a trip to. */
const SNOWFIELD = { name: "E2E Snowfield", latitude: 46.123, longitude: -101.456, timezone: "America/Chicago" };
/**
 * The places the tests look up, as Open-Meteo's geocoding has them: trips, home cities and neutral-site venues.
 * Any other name is unknown, as a misspelt one is.
 */
const PLACES = [
  { ...SNOWFIELD, country_code: "US", admin1: "North Dakota" },
  {
    name: "Boston",
    latitude: 42.35843,
    longitude: -71.05977,
    timezone: "America/New_York",
    country_code: "US",
    admin1: "Massachusetts",
  },
  {
    name: "Denver",
    latitude: 39.73915,
    longitude: -104.9847,
    timezone: "America/Denver",
    country_code: "US",
    admin1: "Colorado",
  },
  {
    name: "Indianapolis",
    latitude: 39.76838,
    longitude: -86.15804,
    timezone: "America/Indiana/Indianapolis",
    country_code: "US",
    admin1: "Indiana",
  },
  {
    name: "Los Angeles",
    latitude: 34.05223,
    longitude: -118.24368,
    timezone: "America/Los_Angeles",
    country_code: "US",
    admin1: "California",
  },
  {
    name: "Manchester",
    latitude: 53.48095,
    longitude: -2.23743,
    timezone: "Europe/London",
    country_code: "GB",
    admin1: "England",
  },
  {
    name: "Mexico City",
    latitude: 19.42847,
    longitude: -99.12766,
    timezone: "America/Mexico_City",
    country_code: "MX",
    admin1: "Mexico City",
  },
  {
    name: "New York",
    latitude: 40.71427,
    longitude: -74.00597,
    timezone: "America/New_York",
    country_code: "US",
    admin1: "New York",
  },
  {
    name: "Paris",
    latitude: 48.85341,
    longitude: 2.3488,
    timezone: "Europe/Paris",
    country_code: "FR",
    admin1: "Île-de-France",
  },
  {
    name: "Phoenix",
    latitude: 33.44838,
    longitude: -112.07404,
    timezone: "America/Phoenix",
    country_code: "US",
    admin1: "Arizona",
  },
  {
    name: "San Francisco",
    latitude: 37.77493,
    longitude: -122.41942,
    timezone: "America/Los_Angeles",
    country_code: "US",
    admin1: "California",
  },
];
/** The made-up name a test looks up to see that no place is found. */
const NOWHERE = "Qqqzzzville";

/** `YYYY-MM-DD` in Snowfield, `n` days from today. */
function snowfieldDay(n) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: SNOWFIELD.timezone }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Sixteen days in Snowfield: mild, then 22 cm of snow on day 2, and a thaw of 15° on day 3. */
function snowfieldForecast() {
  const days = Array.from({ length: 16 }, (_, i) =>
    i === 2
      ? { code: 75, max: -3, min: -9, snow: 22 }
      : i === 3
        ? { code: 3, max: 12, min: 2, snow: 0 }
        : { code: 3, max: 2, min: -4, snow: 0 },
  );
  return {
    timezone: SNOWFIELD.timezone,
    current: { temperature_2m: 1, weather_code: 3 },
    daily: {
      time: days.map((_, i) => snowfieldDay(i)),
      weather_code: days.map((d) => d.code),
      temperature_2m_max: days.map((d) => d.max),
      temperature_2m_min: days.map((d) => d.min),
      precipitation_probability_max: days.map((d) => (d.snow ? 95 : 10)),
      wind_gusts_10m_max: days.map(() => 20),
      rain_sum: days.map(() => 0),
      showers_sum: days.map(() => 0),
      snowfall_sum: days.map((d) => d.snow),
    },
  };
}

/** Everywhere but Snowfield: sunny, 21° / 9° (Celsius), dry and calm, for sixteen days. */
const FAIR = { code: 0, max: 21, min: 9 };

/** A fixed zone from the longitude ("Etc/GMT+7" at Phoenix): what "today" is there, for the forecast's days. */
function zoneAt(longitude) {
  const hours = Math.round(longitude / 15);
  return hours === 0 ? "UTC" : `Etc/GMT${hours > 0 ? "-" : "+"}${Math.abs(hours)}`;
}

/** The fair forecast anywhere but Snowfield, dated from today where it is. */
function fairForecast(longitude) {
  const timezone = zoneAt(longitude);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date());
  const time = Array.from({ length: 16 }, (_, i) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
  const each = (value) => time.map(() => value);
  return {
    timezone,
    current: { temperature_2m: 15, weather_code: FAIR.code },
    daily: {
      time,
      weather_code: each(FAIR.code),
      temperature_2m_max: each(FAIR.max),
      temperature_2m_min: each(FAIR.min),
      precipitation_probability_max: each(0),
      wind_gusts_10m_max: each(12),
      rain_sum: each(0),
      showers_sum: each(0),
      snowfall_sum: each(0),
    },
  };
}

/** A Winter Storm Warning over Snowfield from the morning of day 2 to the evening of day 3 (Central time). */
function snowfieldAlerts() {
  return {
    features: [
      {
        properties: {
          id: "urn:oid:e2e.snowfield.winter-storm",
          event: "Winter Storm Warning",
          severity: "Severe",
          status: "Actual",
          headline: "Winter Storm Warning issued for E2E Snowfield",
          effective: new Date().toISOString(),
          onset: `${snowfieldDay(2)}T06:00:00-06:00`,
          ends: `${snowfieldDay(3)}T18:00:00-06:00`,
          expires: `${snowfieldDay(3)}T18:00:00-06:00`,
        },
      },
    ],
  };
}

/** Answers with JSON. */
function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

/** The weather stand-ins; true when the request was one of them. */
function weather(url, res) {
  if (url.pathname === "/open-meteo/geocode") {
    const name = url.searchParams.get("name") ?? "";
    const place = PLACES.find((p) => p.name.toLowerCase() === name.trim().toLowerCase());
    // Open-Meteo answers a name it doesn't know without results.
    if (!place && name !== NOWHERE) console.warn(`Geocode stand-in: no place "${name}"; add it to PLACES`);
    json(res, 200, place ? { results: [place] } : {});
    return true;
  }
  if (url.pathname === "/open-meteo/forecast") {
    const here =
      url.searchParams.get("latitude") === SNOWFIELD.latitude.toFixed(2) &&
      url.searchParams.get("longitude") === SNOWFIELD.longitude.toFixed(2);
    json(res, 200, here ? snowfieldForecast() : fairForecast(Number(url.searchParams.get("longitude") ?? 0)));
    return true;
  }
  if (url.pathname === "/nws/alerts") {
    if (url.searchParams.get("point") === `${SNOWFIELD.latitude.toFixed(3)},${SNOWFIELD.longitude.toFixed(3)}`)
      json(res, 200, snowfieldAlerts());
    else json(res, 200, { features: [] });
    return true;
  }
  return false;
}

/** Starts the stand-in on a port (0 for any free one); resolves to its server once it listens. */
export function startMock(port) {
  const requests = [];
  /** Live games the tests scripted, by ESPN event id. */
  const live = new Map();
  /** Made-up players the tests scripted, by ESPN-style id. */
  const athletes = new Map();
  /** How long real players' career numbers take to come, by ESPN id, when a test made them slow. */
  const slow = new Map();
  /** Players whose career numbers (/stats) have been asked for, from ESPN through here. */
  const statsRead = new Set();
  /** Passes a read on to ESPN, as it answered. */
  const passOn = (res, target) =>
    fetch(target, { headers: { accept: "application/json" } })
      .then(async (r) => {
        res.writeHead(r.status, { "content-type": "application/json" });
        res.end(await r.text());
      })
      .catch(() => res.writeHead(502).end());
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const base = `http://127.0.0.1:${server.address().port}`;
    if (req.method === "GET" && url.pathname === "/requests") {
      const contains = url.searchParams.get("contains") ?? "";
      const matching = requests.filter((r) => r.prompt.includes(contains));
      if (url.searchParams.has("count")) return json(res, 200, { count: matching.length });
      const found = matching.at(-1);
      res.writeHead(found ? 200 : 404, { "content-type": "application/json" });
      res.end(JSON.stringify(found ?? null));
      return;
    }
    if (req.method === "GET" && weather(url, res)) return;
    if (req.method === "GET" && url.pathname === "/health") {
      res.end("ok");
      return;
    }
    const scripted = url.pathname.match(/^\/_test\/live\/(\d+)$/);
    if (scripted && req.method === "PUT") {
      let raw = "";
      req.on("data", (chunk) => (raw += chunk));
      req.on("end", () => {
        live.set(scripted[1], JSON.parse(raw));
        res.end("ok");
      });
      return;
    }
    if (scripted && req.method === "DELETE") {
      live.delete(scripted[1]);
      res.end("ok");
      return;
    }
    const athlete = url.pathname.match(/^\/_test\/athlete\/(\d+)$/);
    if (athlete && req.method === "PUT") {
      let raw = "";
      req.on("data", (chunk) => (raw += chunk));
      req.on("end", () => {
        athletes.set(athlete[1], JSON.parse(raw));
        res.end("ok");
      });
      return;
    }
    const delay = url.pathname.match(/^\/_test\/athlete-delay\/(\d+)$/);
    if (delay && req.method === "PUT") {
      let raw = "";
      req.on("data", (chunk) => (raw += chunk));
      req.on("end", () => {
        slow.set(delay[1], Number(JSON.parse(raw).ms));
        res.end("ok");
      });
      return;
    }
    if (delay && req.method === "DELETE") {
      slow.delete(delay[1]);
      res.end("ok");
      return;
    }
    if (req.method === "GET" && url.pathname === "/_test/athletes-read") {
      const ids = (url.searchParams.get("ids") ?? "").split(",").filter(Boolean);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ read: ids.filter((id) => statsRead.has(id)) }));
      return;
    }
    const read = url.pathname.match(/^\/espn\/athletes\/(\d+)(\/\w+)?$/);
    if (req.method === "GET" && read) {
      const scripted = athletes.get(read[1]);
      if (read[2] === "/stats") statsRead.add(read[1]);
      const target = `${ESPN_ATHLETES}/${read[1]}${read[2] ?? ""}${url.search}`;
      if (!scripted && read[2] === "/stats" && slow.has(read[1])) {
        setTimeout(() => passOn(res, target), slow.get(read[1]));
        return;
      }
      if (!scripted) return passOn(res, target);
      const part = read[2]?.slice(1);
      const body =
        part === "stats"
          ? scripted.stats
          : part === "gamelog"
            ? scripted.gamelog?.[url.searchParams.get("season") ?? "current"]
            : undefined;
      res.writeHead(body ? 200 : 404, { "content-type": "application/json" });
      res.end(JSON.stringify(body ?? { code: 404 }));
      return;
    }
    if (req.method === "GET" && url.pathname === "/espn/summary") {
      const event = url.searchParams.get("event") ?? "";
      if (live.has(event)) {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(live.get(event)));
        return;
      }
      fetch(`${ESPN_SUMMARY}?event=${encodeURIComponent(event)}`, { headers: { accept: "application/json" } })
        .then(async (r) => {
          res.writeHead(r.status, { "content-type": "application/json" });
          res.end(await r.text());
        })
        .catch(() => res.writeHead(502).end());
      return;
    }
    const redirect = url.pathname.match(/^\/grounding-api-redirect\/(\w+)$/);
    if (redirect) {
      res.writeHead(302, { location: REDIRECTS[redirect[1]] ?? "https://www.espn.com/" }).end();
      return;
    }
    const gemini = url.pathname.match(/^\/v1(?:beta)?\/models\/([^/:]+):(streamGenerateContent|generateContent)$/);
    if (req.method === "POST" && (url.pathname === "/v1/messages" || gemini)) {
      let raw = "";
      req.on("data", (chunk) => (raw += chunk));
      req.on("end", () => {
        const body = JSON.parse(raw);
        const prompt = gemini ? geminiText(body) : JSON.stringify(body.messages?.[0] ?? "");
        requests.push({
          api: gemini ? "gemini" : "claude",
          url: req.url,
          headers: { "anthropic-beta": req.headers["anthropic-beta"] ?? null },
          body,
          prompt,
        });
        if (requests.length > 50) requests.shift();
        const run = !gemini
          ? streamClaude(res, body)
          : gemini[2] === "generateContent"
            ? generateGemini(res, body, gemini[1], base)
            : /\[\[1\]\]/.test(prompt)
              ? streamTranslation(res, body, gemini[1])
              : streamGemini(res, body, gemini[1], base);
        run.catch(() => res.end());
      });
      return;
    }
    res.writeHead(404).end();
  });
  const liveApi = new WebSocketServer({ noServer: true });
  server.on("upgrade", (req, socket, head) => {
    if (!/BidiGenerateContent/.test(req.url ?? "")) return socket.destroy();
    liveApi.handleUpgrade(req, socket, head, (ws) => liveSession(ws, requests, req.url));
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const server = await startMock(Number(process.env.MOCK_AI_PORT ?? 3298));
  console.log(`Mock model APIs on http://127.0.0.1:${server.address().port}`);
}

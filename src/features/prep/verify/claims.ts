/**
 * The web check's first step: a model (no web) reads the finished prep and the site's data, lists the prep's
 * factual claims, and holds each against the site's data. The site's numbers are computed from ESPN and are the
 * authority: a claim that contradicts them is corrected in the prep from them, and only the claims the site's
 * data can't settle go on to Google Search (so a web page never overrides a computed stat). Pure, unit tested in
 * tests/unit/prep-verify.test.ts.
 */
import { z } from "zod";
import { SECTIONS, type Section } from "./types";

/** Most claims a check lists, and most it sends to Google Search (a Live answer is spoken: each line takes time). */
const MAX_CLAIMS = 24;
export const MAX_WEB_CLAIMS = 8;

export interface FoundClaim {
  id: string;
  section: Section;
  quote: string;
  /** Whether the site's data speaks to it. */
  kind: "data" | "web";
  /** Held against the site's data: it agrees, it contradicts it, or the data says nothing. */
  data: "match" | "conflict" | "absent";
  correction?: string;
  basis?: string;
}

export const CLAIMS_JSON_SCHEMA = {
  type: "object",
  properties: {
    claims: {
      type: "array",
      items: {
        type: "object",
        properties: {
          section: { type: "string", enum: [...SECTIONS] },
          quote: { type: "string" },
          kind: { type: "string", enum: ["data", "web"] },
          data: { type: "string", enum: ["match", "conflict", "absent"] },
          correction: { type: "string" },
          basis: { type: "string" },
        },
        required: ["section", "quote", "kind", "data"],
      },
    },
  },
  required: ["claims"],
} as const;

const answerSchema = z.object({
  claims: z.array(
    z.object({
      section: z.enum(SECTIONS),
      quote: z.string(),
      kind: z.enum(["data", "web"]),
      data: z.enum(["match", "conflict", "absent"]),
      correction: z.string().optional(),
      basis: z.string().optional(),
    }),
  ),
});

const SYSTEM = `你是体育新闻的事实核查编辑。你会收到一份 NBA 赛前稿（<prep>）和本站从 ESPN 读取的数据（<site_data>）。

任务：找出稿子里可以核实的事实说法，并逐条对照 <site_data>。
- 要找的：数字和统计（比分、战绩、排名、场均、命中率、近况）、伤病和出战状态、首发、交易与签约、纪录与里程碑、日期和生日、引语（谁说了什么）、新闻事件。
- 不要的：观点、评级、预测、修辞、采访问题本身、"待确认"之类已经自带保留的说法。
- 最多 ${MAX_CLAIMS} 条，优先最关键、最容易出错的（伤病与出战、近期数据、纪录、交易、引语）。

每条：
- section：在哪一部分。brief 是研究简报，monologue 是独白，questions 是采访问题。
- quote：从稿子原文逐字复制的一小段（8 到 60 个字），能单独定位这条说法。必须和原文一字不差，不要改写，不要包含 Markdown 符号（** 、# 、链接）。
- kind：<site_data> 里有能对照的内容就是 "data"，否则是 "web"（需要上网核实）。
- data：对照 <site_data>：一致 "match"，不一致 "conflict"，没有相关资料 "absent"（kind 为 web 时一定是 absent）。
- correction：只在 conflict 时写：把 quote 按 <site_data> 改正后的文字，只改错的部分，其余一字不动。
- basis：对照的是 <site_data> 的哪一项，一句话，不超过 40 个字（data 为 absent 时省略）。

<site_data> 是本站用 ESPN 数据算出来的，以它为准。只输出 JSON。`;

export function claimsPrompt(content: string, siteData: string, today: string): { system: string; user: string } {
  return {
    system: SYSTEM,
    user: [
      `今天：${today}（美东时间）`,
      "",
      "<prep>",
      content,
      "</prep>",
      "",
      "<site_data>",
      siteData,
      "</site_data>",
    ].join("\n"),
  };
}

/** Collapses Markdown emphasis and spacing, for finding a quote the model copied in a prep. */
const plain = (s: string) =>
  s
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();

const count = (haystack: string, needle: string) => (needle ? haystack.split(needle).length - 1 : 0);

/**
 * The model's answer as claims: only those whose quote is really in the prep (a made-up quote can't be marked
 * or corrected), each once, numbered c1, c2... in the order they come in the prep.
 */
export function readClaims(raw: unknown, content: string): FoundClaim[] {
  const parsed = answerSchema.safeParse(raw);
  if (!parsed.success) return [];
  const text = plain(content);
  const seen = new Set<string>();
  return parsed.data.claims
    .map((c) => ({ ...c, quote: plain(c.quote) }))
    .filter((c) => c.quote.length >= 4 && c.quote.length <= 200 && text.includes(c.quote))
    .filter((c) => !seen.has(c.quote) && seen.add(c.quote))
    .map((c) => ({
      ...c,
      data: c.kind === "web" ? ("absent" as const) : c.data,
      correction: c.data === "conflict" ? c.correction?.trim() || undefined : undefined,
      basis: c.basis?.trim() || undefined,
    }))
    .sort((a, b) => text.indexOf(a.quote) - text.indexOf(b.quote))
    .slice(0, MAX_CLAIMS)
    .map((c, i) => ({ id: `c${i + 1}`, ...c }));
}

/**
 * The prep with its data conflicts corrected from the site's data: a claim's words are replaced where they occur
 * exactly once in the prep's text, so nothing else changes. Returns the claims it corrected.
 */
export function applyCorrections(content: string, claims: FoundClaim[]): { content: string; fixed: Set<string> } {
  let out = content;
  const fixed = new Set<string>();
  for (const c of claims) {
    if (c.data !== "conflict" || !c.correction || c.correction === c.quote) continue;
    if (count(out, c.quote) !== 1) continue;
    out = out.replace(c.quote, () => c.correction!);
    fixed.add(c.id);
  }
  return { content: out, fixed };
}

/** The claims Google Search checks: the ones the site's data can't settle, the first few in the prep. */
export function webClaims(claims: FoundClaim[]): FoundClaim[] {
  return claims.filter((c) => c.data === "absent").slice(0, MAX_WEB_CLAIMS);
}

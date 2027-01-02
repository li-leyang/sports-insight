/**
 * The web check's second step: the claims the site's data can't settle, checked with Grounding with Google
 * Search. The grounded answer is one line per claim ("[c3] 已核实：…"), read back line by line and shown as
 * written, with the pages each line drew on. Pure, unit tested in tests/unit/prep-verify.test.ts.
 */
import type { GroundedAnswer } from "@/lib/gemini/grounded";
import type { FoundClaim } from "./claims";
import type { ClaimStatus, WebLine } from "./types";

const SYSTEM = `你是 NBA 新闻的事实核查员，用 Google 搜索逐条核实用户给出的说法。
- 每条只输出一行，格式严格为：[编号] 结论：说明
- 结论只能是"已核实""未核实""有冲突"之一：找到可靠来源证实是"已核实"；查不到或来源不一是"未核实"；可靠来源说的不一样是"有冲突"。
- 说明用简体中文，不超过 50 个字，写出依据的媒体和报道日期；有冲突时写出可靠来源的说法。
- 只用最近、权威的来源（NBA 官方、ESPN、The Athletic、球队官网和跟队记者）。
- 不要输出其他任何内容，不要寒暄，不要总结。`;

export function searchPrompt(claims: FoundClaim[], today: string): { system: string; user: string } {
  return {
    system: SYSTEM,
    user: [
      `今天是 ${today}（美东时间）。请用 Google 搜索逐条核实下面关于 NBA 的说法：`,
      ...claims.map((c) => `[${c.id}] ${c.quote}`),
    ].join("\n"),
  };
}

const VERDICTS: [RegExp, ClaimStatus][] = [
  [/^(已核实|已证实|属实|supported|verified|confirmed)/i, "verified"],
  [/^(有冲突|冲突|不符|不实|contradicted|conflict)/i, "conflict"],
  [/^(未核实|无法核实|未证实|unverified|not verified|unclear)/i, "unverified"],
];

const LINE = /^\s*[[【(（]?\s*[cC]\s*(\d{1,2})\s*[\]】)）]?\s*[:：.、-]?\s*(.+)$/;

/**
 * The grounded answer's line for each claim asked about, with its verdict and the pages Google's grounding ties
 * to it. A claim without a readable line is left out (it stays unchecked); so is a line for a claim not asked.
 */
export function readWebLines(answer: Pick<GroundedAnswer, "text" | "pages" | "supports">, ids: string[]): WebLine[] {
  const lines: WebLine[] = [];
  // Each line's place in the answer, in UTF-8 bytes, as the grounding's segments measure it.
  let start = 0;
  for (const raw of answer.text.split("\n")) {
    const end = start + new TextEncoder().encode(raw).length;
    const lineStart = start;
    start = end + 1;
    const match = raw.match(LINE);
    if (!match) continue;
    const id = `c${Number(match[1])}`;
    if (!ids.includes(id) || lines.some((l) => l.id === id)) continue;
    const rest = match[2].trim();
    const status = VERDICTS.find(([re]) => re.test(rest))?.[1];
    if (!status) continue;
    const pages = new Set<number>();
    for (const s of answer.supports) {
      const inLine =
        s.startByte !== undefined && s.endByte !== undefined
          ? s.startByte < end && s.endByte > lineStart
          : Boolean(s.text && raw.includes(s.text.trim()));
      if (inLine) s.pages.forEach((p) => pages.add(p));
    }
    const sources = [...pages]
      .map((p) => answer.pages[p])
      .filter((p) => p?.uri)
      .map((p) => ({ url: p.uri, ...(p.title ? { title: p.title } : {}) }));
    lines.push({ id, status, text: rest, sources });
  }
  return lines;
}

/**
 * Google's Search Suggestions, to show exactly as given, or undefined when they carry anything that could run
 * script (they never should: Google sends styles, inline SVG and links). Refusing, rather than cleaning, keeps
 * what is shown unmodified, as the Gemini API terms require.
 */
export function safeSuggestions(html: string | undefined): string | undefined {
  if (!html || html.length > 100_000) return undefined;
  if (/<\s*(script|iframe|object|embed|form|meta|link|base)\b/i.test(html)) return undefined;
  if (/\son[a-z]+\s*=/i.test(html) || /javascript:/i.test(html)) return undefined;
  return html;
}

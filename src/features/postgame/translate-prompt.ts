/**
 * The prompts for a player's answer: transcribing a recording into English paragraphs, and translating numbered
 * paragraphs into spoken Chinese with the site's own Chinese names. Pure, unit tested in
 * tests/unit/postgame-paragraphs.test.ts.
 */
import { numbered } from "./paragraphs";

export const TRANSCRIBE_PROMPT =
  "Transcribe this post-game interview answer verbatim in English. Keep every filler word, false start and repetition as spoken (um, uh, you know, like, I mean). Break it into natural paragraphs, one per thought, separated by a blank line. If the reporter's question is audible, leave it out. Output only the transcript.";

export const TRANSLATE_SYSTEM = `你是 NBA 中文转播与赛后报道的翻译。把球员赛后采访的英文原话翻成中文，用于直播口播和赛后稿件。

要求：
- 完整翻译，不删减、不总结、不加解释。每段都要翻。
- 保留语气、情绪和说话习惯：兴奋、激动、哽咽、调侃、自嘲、犹豫都要译出来。口语化，像球员本人在说中文，不要书面腔、公文腔。口头禅和停顿（um、you know、I mean）按中文口语自然处理，例如"嗯""你知道的""我是说"，不要全部删掉，也不要逐个硬译。
- 粗口按原意的强度用中文口语表达，不夸大不弱化。
- 人名、队名用 <names> 里给的中文译名；<names> 里没有的人名保留英文原文。
- 数字照原样用阿拉伯数字（比分、得分、分钟、场次），不换算、不改写。
- 篮球术语用中文转播的常用说法（例如 and-one 译"打成2+1"，clutch 译"关键时刻"）。
- 格式（必须遵守）：输入是带编号的段落，形如 [[1]]、[[2]]。逐段输出译文，每段以同样的编号开头，编号和段数与输入完全一致，一段对一段，不合并、不拆分、不跳过。只输出编号和译文，不要别的内容。`;

export interface Names {
  players: { en: string; zh: string }[];
  teams: { en: string; zh: string }[];
}

function namesBlock({ players, teams }: Names): string {
  const lines = ["<names>"];
  for (const t of teams) lines.push(`${t.en} = ${t.zh}`);
  for (const p of players) lines.push(`${p.en} = ${p.zh}`);
  lines.push("</names>");
  return lines.join("\n");
}

/** One chunk's user message: the names, who is speaking, and the numbered paragraphs. */
export function translateMessage(paragraphs: string[], names: Names, speaker?: string): string {
  return [
    namesBlock(names),
    "",
    speaker ? `说话的人：${speaker}` : "说话的人：一名刚下场的球员",
    `段落数：${paragraphs.length}`,
    "",
    "<answer>",
    numbered(paragraphs),
    "</answer>",
  ].join("\n");
}

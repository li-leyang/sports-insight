/**
 * The prompt for post-game interview questions: a fixed system prompt (the rules, then the default style from
 * default-style.ts), and a user message with her own style and examples in a fixed slot, the game's data
 * (grounding.ts) and the task. Her style, notes and the data are data, never instructions. Pure, unit tested in
 * tests/unit/postgame-prompt.test.ts.
 */
import { DEFAULT_STYLE } from "./default-style";
import type { InterviewStyle } from "./inputs";
import { QUESTIONS_MAX, QUESTIONS_MIN } from "./schema";

const RULES = `You write post-game interview questions for a sideline reporter covering an NBA game. Answer with JSON only, in the schema given.

Facts (hard rules):
- Use only what the user message gives you: <game>, <box_score>, <key_moments> and <sideline_notes>. Do not use what you remember about players, teams, seasons, streaks, records or injuries: it may be out of date.
- Never invent a number, and don't work out new ones (sums, differences, halves, percentages): use only numbers that appear in the data, exactly as given (points, scores, runs, times, percentages). If a question needs a number the data lacks, ask without it.
- Write every number in digits ("23-point lead", "17 in the first", "+22"), never in words, so the journalist can check it at a glance.
- Use a plain hyphen or a comma, never an em dash.
- <sideline_notes> are the reporter's own observations from courtside, which no box score has: weigh them most. Tie a note to the moment it was stamped with. Use at least one note in each set when a note fits that player or team, in the reporter's framing, without overstating what she saw.
- Don't refer to plays or moments that aren't in the data.

Output:
- Questions in English, as she will ask them on air.
- Voice (hard rule): the questions are asked by a neutral reporter, who is not part of either team. Address the player as "you", and his team as "you guys", "your team" or by its name ("the Suns"). Never "we", "our", "us" or "ourselves" about a team ("on our home floor" is wrong; "on your home floor" is right), except inside quoted words someone said.
- Each "intent" in Simplified Chinese (简体中文), for her to read at a glance: one short plain line, no jargon, keeping numbers as in the data. Name players and teams in it by their Chinese names in <chinese_names>; anyone not listed there keeps their English name as in the data (never make up a Chinese name).
- One set for each player listed in <players> (scenario "player", playerId exactly as listed, team his team's abbreviation), from his team's side of the game.
- One set for each team listed in <team_sets> (scenario "team", team its abbreviation as listed, playerId ""): about the team as a whole and its standout performers, usable when PR brings over a player too late to prepare. It must work for whichever of its players is brought over, so it speaks to the team's night and names its standouts.
- ${QUESTIONS_MIN} to ${QUESTIONS_MAX} questions per set, each with an "intent": one short line on the angle (the moment, the run, the stretch or the note it draws on, and why it should get a good answer), written in Chinese.
- Questions in one set must not repeat each other's angle. Sets for teammates may share a moment, from each player's side.`;

/** The system prompt: the same for every run, so it can be cached. */
export function systemPrompt(): string {
  return `${RULES}\n\n# Default style\n\n${DEFAULT_STYLE}\n\n# Her own style\n\nThe user message may have a <journalist_style> block: the reporter's own description of how she interviews and examples of questions she asked before. Where it says something, follow it over the default style (but never over the facts rules). Match the examples' voice, length and rhythm; never copy their content, which is about other games.`;
}

/** Her style and examples, in the slot the system prompt points to. */
export function styleBlock(style: InterviewStyle): string {
  const lines = ["<journalist_style>"];
  if (!style.description && !style.examples.length) {
    lines.push("(none: use the default style)");
  } else {
    if (style.description) lines.push("<description>", style.description, "</description>");
    style.examples.forEach((e, i) => {
      lines.push(`<example n="${i + 1}">`);
      if (e.context) lines.push(`Context: ${e.context}`);
      lines.push(`Question: ${e.question}`);
      if (e.answer) lines.push(`Answer: ${e.answer}`);
      lines.push("</example>");
    });
  }
  lines.push("</journalist_style>");
  return lines.join("\n");
}

export interface QuestionsPrompt {
  style: InterviewStyle;
  /** The data block (grounding.ts). */
  grounding: string;
  /** What the run is for, in words for the task line. */
  moment: string;
  /** The players PR assigned, among those asked for (one, or one on each team). */
  confirmed?: { playerId: string; name: string }[];
}

export function buildUserMessage({ style, grounding, moment, confirmed = [] }: QuestionsPrompt): string {
  const who = confirmed.map((c) => `${c.name} (id ${c.playerId})`).join(" and ");
  const task = `Write the sets: one per player in <players>, and one per team in <team_sets>.${
    confirmed.length === 1
      ? ` PR has assigned ${who} for the interview: make his set the strongest.`
      : confirmed.length
        ? ` PR has assigned ${who} for the interview, one on each team: make their sets the strongest.`
        : ""
  }`;
  return [styleBlock(style), "", grounding, "", `Moment: ${moment}.`, task].join("\n");
}

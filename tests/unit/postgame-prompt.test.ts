import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_STYLE } from "@/features/postgame/default-style";
import { buildGrounding, stampText } from "@/features/postgame/grounding";
import { buildUserMessage, styleBlock, systemPrompt } from "@/features/postgame/prompt";
import { liveGame } from "../support/live-game";

const game = liveGame(
  [
    [3, "1:00", "H", 3, "b"],
    [4, "4:30", "A", 2, "w"],
    [4, "4:00", "H", 2, "m"],
  ],
  { period: 4, clock: "3:58" },
);
const notes = [
  {
    body: "Coach pulled Murray aside at the timeout",
    period: 4,
    clock: "4:40",
    homeScore: 3,
    awayScore: 0,
    state: "in" as const,
  },
];

describe("post-game prompt", () => {
  it("keeps the default style in its own file and puts it after the rules in the system prompt", () => {
    const system = systemPrompt();
    expect(system).toContain(DEFAULT_STYLE);
    expect(system.indexOf("Facts (hard rules)")).toBeLessThan(system.indexOf(DEFAULT_STYLE));
    expect(system).toMatch(/No X's and O's/);
    expect(system).toContain("<journalist_style>");
    // The prompt itself doesn't change with her style, so it caches.
    expect(systemPrompt()).toBe(system);
  });

  it("injects her style and examples in the fixed slot, first in the user message", () => {
    const style = {
      description: "Short and warm, always one about teammates.",
      examples: [
        { context: "After a buzzer-beater", question: "What did you see on the last play?", answer: "" },
        { context: "", question: "Who did you hug first?", answer: "My mom, man." },
      ],
    };
    const block = styleBlock(style);
    expect(block).toBe(
      [
        "<journalist_style>",
        "<description>",
        "Short and warm, always one about teammates.",
        "</description>",
        '<example n="1">',
        "Context: After a buzzer-beater",
        "Question: What did you see on the last play?",
        "</example>",
        '<example n="2">',
        "Question: Who did you hug first?",
        "Answer: My mom, man.",
        "</example>",
        "</journalist_style>",
      ].join("\n"),
    );
    const user = buildUserMessage({ style, grounding: "<game>x</game>", moment: "Q4 with 3:58 left" });
    expect(user.startsWith(block)).toBe(true);
    expect(user).toContain("<game>x</game>");
    expect(user).toContain("Moment: Q4 with 3:58 left.");
    expect(styleBlock({ description: "", examples: [] })).toBe(
      "<journalist_style>\n(none: use the default style)\n</journalist_style>",
    );
  });

  it("asks for the confirmed player's refresh by name", () => {
    const user = buildUserMessage({
      style: { description: "", examples: [] },
      grounding: "",
      moment: "the final buzzer",
      confirmed: { playerId: "m", name: "Dejounte Murray" },
    });
    expect(user).toContain("PR has just confirmed Dejounte Murray (id m)");
  });

  it("grounds the model in the score, box scores, moments, stamped notes and the players asked for", () => {
    const g = buildGrounding({ game, teamId: "21", playerIds: ["b", "m", "nobody"], notes });
    expect(g.text).toContain("Golden State Warriors (GS) at Phoenix Suns (PHX)");
    expect(g.text).toContain("Status: Q4 3:58 left");
    expect(g.text).toContain("Interviewing: Phoenix Suns (PHX), who leads by 3.");
    expect(g.text).toContain('<box_score team="PHX" interviewing="yes">');
    expect(g.text).toMatch(/- Devin Booker \(id b, starter\) · 30 MIN · 32 PTS/);
    expect(g.text).toContain("- [Q4 4:40 · GS 0-3 PHX] Coach pulled Murray aside at the timeout");
    expect(g.text).toContain("- id b: Devin Booker\n- id m: Dejounte Murray");
    // Only players in the box score get a set.
    expect(g.playerIds).toEqual(["b", "m"]);
    expect(g.known.has("32")).toBe(true);
    expect(g.snapshot).toMatchObject({ state: "in", period: 4, clock: "3:58", home: { score: 5 }, away: { score: 2 } });
  });

  it("stamps notes with where the game stood", () => {
    const abbr = { home: "PHX", away: "GS" };
    expect(stampText({ state: "pre" }, abbr)).toBe("before tip-off");
    expect(stampText({ state: "in", period: 5, clock: "1:02", homeScore: 110, awayScore: 108 }, abbr)).toBe(
      "OT 1:02 · GS 108-110 PHX",
    );
    expect(stampText({ state: "post", period: 4, clock: "0.0", homeScore: 110, awayScore: 107 }, abbr)).toBe(
      "after the final · GS 107-110 PHX",
    );
  });

  it("keeps no one's real interview examples in the repository", () => {
    // Her examples live in interview_styles only: the post-game feature has no example data files.
    const files = readdirSync("src/features/postgame");
    expect(files.filter((f) => /example|few.?shot|sample/i.test(f))).toEqual([]);
    expect(readFileSync("src/features/postgame/default-style.ts", "utf8")).not.toMatch(/Answer:|Question:/);
  });
});

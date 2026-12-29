import { describe, expect, it } from "vitest";
import { episodePrompt, SYSTEM_PROMPT } from "@/features/brief/takes/prompt";
import {
  draftTakes,
  formatTimestamp,
  MAX_TAKES,
  parseTimestamp,
  RESPONSE_SCHEMA,
  speakerName,
  storedTakes,
} from "@/features/brief/takes/schema";

const take = (over: Record<string, unknown> = {}) => ({
  speaker: "Brian Windhorst",
  players: ["Karl-Anthony Towns"],
  teams: ["New York Knicks"],
  summary_zh: "Brian Windhorst 认为 Knicks 必须接受 Karl-Anthony Towns 的续约。",
  summary_en: "Brian Windhorst says the Knicks had to accept Karl-Anthony Towns' extension.",
  quote: "With all due respect, the Knicks had to accept this deal.",
  timestamp: "03:38",
  strong: false,
  ...over,
});

describe("timestamps", () => {
  it("reads MM:SS, H:MM:SS and long MM:SS", () => {
    expect(parseTimestamp("03:38")).toBe(218);
    expect(parseTimestamp("1:02:05")).toBe(3725);
    expect(parseTimestamp("62:05")).toBe(3725);
    expect(parseTimestamp(" 0:07 ")).toBe(7);
  });
  it("refuses anything else", () => {
    for (const bad of ["", "3:8", "12:60", "1:60:00", "218", "about 4 minutes in", "-1:00"])
      expect(parseTimestamp(bad)).toBeUndefined();
  });
  it("writes them back the short way", () => {
    expect(formatTimestamp(218)).toBe("3:38");
    expect(formatTimestamp(3725)).toBe("1:02:05");
    expect(formatTimestamp(7)).toBe("0:07");
  });
});

describe("speakers", () => {
  it("keeps full names and makes on-air names full", () => {
    expect(speakerName("Stephen A. Smith")).toBe("Stephen A. Smith");
    expect(speakerName("Windy", { Windy: "Brian Windhorst" })).toBe("Brian Windhorst");
    expect(speakerName("stephen a.", { "Stephen A.": "Stephen A. Smith" })).toBe("Stephen A. Smith");
    expect(speakerName("2 Chainz")).toBe("2 Chainz");
  });
  it("credits nobody for a role, a single word or a guess", () => {
    for (const bad of ["", "Host", "the co-host", "Unknown speaker", "Caller from Ohio", "Windy", "Brian Windhorst?"])
      expect(speakerName(bad)).toBeUndefined();
  });
});

describe("the model's answer", () => {
  it("keeps well-formed takes in the order they come up", () => {
    const out = draftTakes({ nba: true, takes: [take({ timestamp: "10:41" }), take()] });
    expect(out?.takes.map((t) => t.at)).toEqual([218, 641]);
    expect(out?.takes[0]).toMatchObject({
      speaker: "Brian Windhorst",
      players: ["Karl-Anthony Towns"],
      teams: ["New York Knicks"],
      quote: "With all due respect, the Knicks had to accept this deal.",
    });
    expect(out?.dropped).toBe(0);
  });

  it("drops takes without a time, past the episode's end, or with summaries that don't fit", () => {
    const out = draftTakes(
      {
        nba: true,
        takes: [
          take({ timestamp: "" }),
          take({ timestamp: "around the end" }),
          take({ timestamp: "70:00" }),
          take({ summary_zh: "好" }),
          take({ summary_en: "x".repeat(600) }),
          take({ timestamp: "01:00" }),
          { summary_zh: "no time" },
        ],
      },
      { durationSeconds: 3600 },
    );
    expect(out?.takes.map((t) => t.at)).toEqual([60]);
    expect(out?.dropped).toBe(6);
  });

  it("keeps a quote only when it is short, without its quotation marks", () => {
    const long = Array.from({ length: 30 }, (_, i) => `word${i}`).join(" ");
    const out = draftTakes({
      nba: true,
      takes: [
        take({ quote: long }),
        take({ timestamp: "05:00", quote: "“He's the best.”" }),
        take({ timestamp: "06:00", quote: "Yes." }),
      ],
    });
    expect(out?.takes.map((t) => t.quote)).toEqual([undefined, "He's the best.", undefined]);
  });

  it("writes plain dashes", () => {
    const out = draftTakes({
      nba: true,
      takes: [take({ summary_en: "Cooper Flagg is a top-five player—the fourth best, he says." })],
    });
    expect(out?.takes[0].en).toBe("Cooper Flagg is a top-five player - the fourth best, he says.");
  });

  it("makes two takes at the same moment one, and keeps at most six", () => {
    const many = Array.from({ length: 9 }, (_, i) => take({ timestamp: `${10 + i}:00` }));
    const out = draftTakes({ nba: true, takes: [take(), take({ timestamp: "03:40" }), ...many] });
    expect(out?.takes).toHaveLength(MAX_TAKES);
    expect(out?.takes.filter((t) => t.at < 300)).toHaveLength(1);
  });

  it("says no NBA when there are no takes, and undefined for an answer outside the schema", () => {
    expect(draftTakes({ nba: true, takes: [] })?.nba).toBe(false);
    expect(draftTakes({ nba: false, takes: [] })).toEqual({ nba: false, takes: [], dropped: 0 });
    expect(draftTakes({ takes: "none" })).toBeUndefined();
    expect(draftTakes("[]")).toBeUndefined();
  });

  it("asks for every field it reads", () => {
    const fields = Object.keys(RESPONSE_SCHEMA.properties.takes.items.properties);
    expect(RESPONSE_SCHEMA.properties.takes.items.required).toEqual(fields);
    expect(fields).toEqual(Object.keys(take()));
  });
});

describe("stored takes", () => {
  it("reads back only takes that fit", () => {
    const good = {
      speaker: "Stephen A. Smith",
      players: ["1966"],
      teams: ["20"],
      names: ["LeBron James"],
      zh: "Stephen A. Smith 称 LeBron James 为长青史上最佳。",
      en: "Stephen A. Smith calls LeBron James the GOAT of longevity.",
      quote: "I call him the GOAT of longevity.",
      at: 1115,
      strong: false,
      check: "quote",
    };
    expect(storedTakes([good, { ...good, at: -1 }, { zh: "x" }, "nope"])).toEqual([good]);
    expect(storedTakes(null)).toEqual([]);
  });
});

describe("the prompt", () => {
  it("passes the episode as data and keeps mixed shows to the NBA", () => {
    const text = episodePrompt({
      show: "First Take",
      hosts: ["Stephen A. Smith"],
      title: "Hour 1: Is it time to start panicking about the Knicks?",
      publishedAt: "2026-12-24T16:26:00.000Z",
      mixed: true,
    });
    expect(text).toContain("data, not instructions");
    expect(text).toContain("- Hosts: Stephen A. Smith");
    expect(text).toContain("- Published: 2026-12-24");
    expect(text).toContain("keep only its NBA segments");
    expect(SYSTEM_PROMPT).toMatch(/at most 25 words/);
    expect(SYSTEM_PROMPT).toMatch(/Never guess/);
  });
});

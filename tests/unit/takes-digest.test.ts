import { describe, expect, it, vi } from "vitest";
import { digestEpisode, type Gemini, QuotaError } from "@/features/brief/takes/digest";
import { lex, zhNames } from "../support/nba-lexicon";
import { mp3 } from "../support/mp3";

const EPISODE = {
  show: "The Hoop Collective",
  hosts: ["Brian Windhorst"],
  title: "KAT Extension Huge For Knicks",
  publishedAt: "2026-12-28T10:00:00Z",
  mixed: false,
  durationSeconds: 900,
  aliases: { Windy: "Brian Windhorst" },
};
// About 10 minutes of (silent) audio.
const AUDIO = { path: "/tmp/episode.mp3", bytes: mp3(23_000), mimeType: "audio/mpeg" };

const take = (over: Record<string, unknown>) => ({
  speaker: "Windy",
  players: ["Karl-Anthony Towns"],
  teams: ["New York Knicks"],
  summary_zh: "Brian Windhorst 认为 Knicks 必须接受 Karl-Anthony Towns 的续约。",
  summary_en: "Brian Windhorst says the Knicks had to accept Karl-Anthony Towns' extension.",
  quote: "With all due respect, the Knicks had to accept this deal.",
  timestamp: "03:38",
  strong: false,
  ...over,
});

const ANSWER = {
  nba: true,
  takes: [
    take({}),
    // Its quote isn't in the audio there, but Towns is: kept without the quote.
    take({ timestamp: "05:00", quote: "Towns is the best big man of his generation, period." }),
    // Neither the quote nor its subject is heard there: dropped.
    take({ timestamp: "07:00", players: ["Cooper Flagg"], teams: ["Dallas Mavericks"], quote: "He is an MVP." }),
  ],
};

const TRANSCRIPTS: Record<number, string> = {
  198: "Yeah, then with all due respect, the Knicks had to accept this deal. Towns's value only went up.",
  280: "and Towns, you know, he's been great for them this year, a deal that makes sense.",
  400: "Let's take a quick break. This episode is brought to you by our sponsors.",
};

class ApiError extends Error {
  constructor(readonly status: number) {
    super(JSON.stringify({ error: { code: status, details: [{ "@type": "RetryInfo", retryDelay: "30s" }] } }));
  }
}

function fake({ busy = [] as string[], checkerDown = false } = {}) {
  const calls: string[] = [];
  const prompts: string[] = [];
  const ai: Gemini = {
    files: {
      upload: vi.fn(async () => ({ name: "files/abc", state: "PROCESSING", uri: undefined })),
      get: vi.fn(async () => ({
        name: "files/abc",
        state: "ACTIVE",
        uri: "https://files/abc",
        mimeType: "audio/mpeg",
      })),
      delete: vi.fn(async () => ({})),
    } as unknown as Gemini["files"],
    models: {
      generateContent: vi.fn(async (p: { model: string; contents: unknown }) => {
        calls.push(p.model);
        if (busy.includes(p.model)) throw new ApiError(429);
        if (p.model === "check") {
          if (checkerDown) throw new ApiError(429);
          // The clips are asked for in the takes' order; each starts 20 seconds before its take.
          expect(JSON.stringify(p.contents)).toContain('"mimeType":"audio/mpeg"');
          const at = [198, 280, 400][calls.filter((m) => m === "check").length - 1];
          return { candidates: [{ content: { parts: [{ text: TRANSCRIPTS[at] }, { audioTranscription: {} }] } }] };
        }
        prompts.push(JSON.stringify(p.contents));
        return { text: JSON.stringify(ANSWER), modelVersion: p.model };
      }),
    } as unknown as Gemini["models"],
  };
  return { ai, calls, prompts };
}

const options = (models: string[]) => ({
  models,
  checkModel: "check",
  lex,
  retryAt: () => "2026-12-30T08:00:00.000Z",
  pollMs: 1,
});

describe("digesting an episode", () => {
  it("keeps the takes heard at their moment, quotes only when heard, tagged, and deletes the upload", async () => {
    const { ai, calls } = fake();
    const digest = await digestEpisode(ai, EPISODE, AUDIO, options(["gemini-helium"]));
    expect(calls).toEqual(["gemini-helium", "check", "check", "check"]);
    expect(digest).toMatchObject({ model: "gemini-helium", nba: true, dropped: 1, unchecked: 0 });
    expect(digest.takes).toEqual([
      expect.objectContaining({
        speaker: "Brian Windhorst",
        players: ["3136195"],
        teams: ["18"],
        quote: "With all due respect, the Knicks had to accept this deal.",
        at: 218,
        check: "quote",
      }),
      expect.objectContaining({ at: 300, check: "subject" }),
    ]);
    expect(digest.takes[1]).not.toHaveProperty("quote");
    expect(ai.files.get).toHaveBeenCalled();
    expect(ai.files.delete).toHaveBeenCalledWith({ name: "files/abc" });
  });

  it("writes the Chinese summaries with the site's names: a glossary in the prompt, then any left in English", async () => {
    const { ai, prompts } = fake();
    const digest = await digestEpisode(ai, EPISODE, AUDIO, { ...options(["gemini-helium"]), names: zhNames });
    // The title names Towns ("KAT") and the Knicks; every team is in the glossary.
    expect(prompts[0]).toContain("Karl-Anthony Towns = 卡尔-安东尼·唐斯");
    expect(prompts[0]).toContain("New York Knicks = 纽约尼克斯 (alone: Knicks = 尼克斯)");
    expect(prompts[0]).toContain("Philadelphia 76ers = 费城76人 (alone: 76ers = 76人)");
    // The model still left them in English: the site's names go in; the commentator and the quote stay English.
    expect(digest.takes[0]).toMatchObject({
      zh: "Brian Windhorst 认为尼克斯必须接受卡尔-安东尼·唐斯的续约。",
      en: "Brian Windhorst says the Knicks had to accept Karl-Anthony Towns' extension.",
      quote: "With all due respect, the Knicks had to accept this deal.",
    });
  });

  it("leaves the summaries as written without the names", async () => {
    const { ai, prompts } = fake();
    const digest = await digestEpisode(ai, EPISODE, AUDIO, options(["gemini-helium"]));
    expect(prompts[0]).not.toContain("Glossary");
    expect(digest.takes[0].zh).toBe("Brian Windhorst 认为 Knicks 必须接受 Karl-Anthony Towns 的续约。");
  });

  it("asks the next model when the first is out of quota", async () => {
    const { ai, calls } = fake({ busy: ["gemini-helium"] });
    const digest = await digestEpisode(ai, EPISODE, AUDIO, options(["gemini-helium", "gemini-3.5-flash-lite"]));
    expect(calls.slice(0, 2)).toEqual(["gemini-helium", "gemini-3.5-flash-lite"]);
    expect(digest.model).toBe("gemini-3.5-flash-lite");
  });

  it("says when to come back when every model is out of quota", async () => {
    const { ai } = fake({ busy: ["gemini-helium", "gemini-3.5-flash-lite"] });
    const run = digestEpisode(ai, EPISODE, AUDIO, options(["gemini-helium", "gemini-3.5-flash-lite"]));
    await expect(run).rejects.toBeInstanceOf(QuotaError);
    await expect(run).rejects.toMatchObject({ retryAt: "2026-12-30T08:00:00.000Z" });
    expect(ai.files.delete).toHaveBeenCalled();
  });

  it("keeps takes unchecked, without quotes, when the checking model is out of quota", async () => {
    const { ai } = fake({ checkerDown: true });
    const digest = await digestEpisode(ai, EPISODE, AUDIO, options(["gemini-helium"]));
    expect(digest.unchecked).toBe(3);
    expect(digest.takes.every((t) => t.check === "unchecked" && !t.quote)).toBe(true);
  });
});

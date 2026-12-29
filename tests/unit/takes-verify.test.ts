import { describe, expect, it } from "vitest";
import { checkTake, quoteHeard, subjectHeard, wordsOf } from "@/features/brief/takes/verify";

// Gemini Transcribe's transcript of 3:18 to 4:28 of The Hoop Collective of Dec. 28, 2026 (an excerpt).
const TRANSCRIPT =
  "They met in the middle closer to Kat's number than the Knicks, but look, Kat wanted to be in New York. He didn't " +
  "push for the max. I do think this is a deal that makes sense for both sides. Yeah, then with all due respect, the " +
  "Knicks had to accept this deal. You know, we've we've seen some extensions that we see happen and, you know, they " +
  "feel pretty good and then two years later, it's like, oh my god, that was a disaster. If if Kat was willing to take " +
  "this deal with the way he's played because, you know, when they when they pause talks, Towns's value has only gone up.";

describe("checking a take against the audio", () => {
  it("normalizes words the way transcripts differ", () => {
    expect(wordsOf("Towns's DONČIĆ, 76ers! We've")).toEqual(["towns", "doncic", "76ers", "weve"]);
  });

  it("hears a quote said there, with small differences", () => {
    expect(quoteHeard("With all due respect, the Knicks had to accept this deal.", TRANSCRIPT)).toBe(true);
    // A repeated word, a dropped filler, "gonna"-like slips.
    expect(quoteHeard("we've seen some extensions that happen and they feel pretty good", TRANSCRIPT)).toBe(true);
  });

  it("doesn't hear a quote that wasn't said, or only partly", () => {
    expect(quoteHeard("The Knicks should trade Karl-Anthony Towns before the deadline.", TRANSCRIPT)).toBe(false);
    expect(quoteHeard("With all due respect, Towns is the best center in the league.", TRANSCRIPT)).toBe(false);
    expect(quoteHeard("deal", TRANSCRIPT)).toBe(false);
  });

  it("hears who a take is about by a full name, a last name or a nickname", () => {
    expect(subjectHeard(["Karl-Anthony Towns"], TRANSCRIPT)).toBe(true);
    expect(subjectHeard(["New York Knicks"], TRANSCRIPT)).toBe(true);
    expect(subjectHeard(["Cooper Flagg", "Dallas Mavericks"], TRANSCRIPT)).toBe(false);
    // A short or everyday last word isn't enough.
    expect(subjectHeard(["Oklahoma City"], "the city was loud")).toBe(false);
  });

  it("keeps a take whose quote or subject is heard, and drops the rest", () => {
    const take = {
      quote: "With all due respect, the Knicks had to accept this deal.",
      players: ["Karl-Anthony Towns"],
      teams: [],
    };
    expect(checkTake(take, TRANSCRIPT)).toEqual({ check: "quote", keepQuote: true });
    expect(checkTake({ ...take, quote: "Made up words that nobody said here." }, TRANSCRIPT)).toEqual({
      check: "subject",
      keepQuote: false,
    });
    expect(checkTake({ quote: undefined, players: ["Cooper Flagg"], teams: [] }, TRANSCRIPT)).toBeUndefined();
    // Nothing to check with: kept, but its quote can't be vouched for.
    expect(checkTake(take, undefined)).toEqual({ check: "unchecked", keepQuote: false });
  });
});

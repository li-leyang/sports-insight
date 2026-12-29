import { describe, expect, it } from "vitest";
import { creditOf, topicOf, topicOfTransaction } from "@/features/brief/classify";

describe("topicOf", () => {
  // Titles from the feeds on 28 December 2026.
  it.each([
    ["Warriors' Stephen Curry to have MRI on hyperextended knee", "injury"],
    ["Damian Lillard Upgraded To Questionable For Tuesday", "injury"],
    ["DeMar DeRozan, Nuggets agree to part ways after less than half a season together: Sources", "release"],
    ["Nuggets Waive DeMar DeRozan", "release"],
    ["Knicks, Karl-Anthony Towns Agree To Four-Year Extension", "extension"],
    ["Pacers Sign Blake Wesley To Rest-Of-Season Contract", "signing"],
    ["Clippers trade Aaron Gordon, Zeke Nnaji to Nuggets", "trade"],
    ["Sixers Notes: Maxey, Embiid, Oubre", "other"],
    ["NBA Power Rankings: Sixers are contenders again as we reflect on 2026", "other"],
    ["Steph Curry needs help, and the Warriors need to make a trade", "other"],
    ["Is it time for the Bulls to blow it up?", "other"],
    ["Sacramento Kings apologize for misspelling on SpongeBob SquarePants bag giveaway", "offcourt"],
    ["Boston takes home win streak into matchup with Cleveland", "game"],
    ["Grizzlies' Ja Morant suspended one game", "suspension"],
  ])("%s -> %s", (title, topic) => {
    expect(topicOf(title)).toBe(topic);
  });

  it("takes ESPN's recap and preview types as games", () => {
    expect(topicOf("Pritchard hits 7 3-pointers, Celtics extend win streak", "", "Recap")).toBe("game");
  });

  it("falls back to the summary's first sentence for a short title", () => {
    expect(topicOf("Pelicans' Zion Williamson", "Zion Williamson will miss two weeks with a hamstring strain.")).toBe(
      "injury",
    );
    expect(topicOf("Kings' Plans", "The Kings are shopping Malik Monk in a trade. Other notes follow.")).toBe("trade");
  });
});

describe("topicOfTransaction", () => {
  it("names the move", () => {
    expect(topicOfTransaction(["trade", "signing"])).toBe("trade");
    expect(topicOfTransaction(["release"])).toBe("release");
    expect(topicOfTransaction(["signing", "extension"])).toBe("extension");
    expect(topicOfTransaction(["signing"])).toBe("signing");
    expect(topicOfTransaction(["assignment"])).toBe("other");
  });
});

describe("creditOf", () => {
  it("credits the insider named next to a reporting word", () => {
    expect(creditOf("The Nuggets are waiving DeRozan, league sources told ESPN's Shams Charania.")).toBe(
      "Shams Charania",
    );
    expect(creditOf("The Kings are listening on Monk, Marc Stein reports.")).toBe("Marc Stein");
    expect(creditOf("According to Jake Fischer of Yahoo Sports, the Bulls are open to it.")).toBe("Jake Fischer");
  });

  it("takes the earliest of several", () => {
    expect(
      creditOf("Chris Haynes reports the deal is done; Shams Charania reported earlier that talks had begun."),
    ).toBe("Chris Haynes");
  });

  it("does not credit an insider merely named", () => {
    expect(creditOf("Shams Charania's podcast had a guest on Tuesday.")).toBeUndefined();
  });

  it("credits the insider whose X post an outlet links", () => {
    expect(
      creditOf("The Nuggets are waiving DeRozan.", '<a href="https://x.com/ShamsCharania/status/123">tweet</a>'),
    ).toBe("Shams Charania");
    expect(creditOf("Done.", '<a href="https://twitter.com/someone/status/1">x</a>')).toBeUndefined();
  });

  it("falls back to the outlet sources told", () => {
    expect(creditOf("The two sides are finalizing a buyout, sources told ESPN on Monday.")).toBe("ESPN");
  });
});

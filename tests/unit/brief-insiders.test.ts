import { describe, expect, it } from "vitest";
import {
  announcedOfficially,
  bylineCredit,
  creditOf,
  creditTier,
  firstCredit,
  moveLabel,
  PUSHED_INSIDERS,
  shortName,
} from "@/features/brief/insiders";

describe("creditOf", () => {
  it("credits the insider named next to a reporting word", () => {
    expect(creditOf("The Nuggets are waiving DeRozan, league sources told ESPN's Shams Charania.")).toBe(
      "Shams Charania",
    );
    expect(creditOf("The Kings are listening on Monk, Marc Stein reports.")).toBe("Marc Stein");
    expect(creditOf("According to Jake Fischer of Yahoo Sports, the Bulls are open to it.")).toBe("Jake Fischer");
  });

  // Each from a real item of December 2026.
  it("reads the ways Hoops Rumors, RealGM, Yahoo and ESPN credit Shams", () => {
    for (const text of [
      // Hoops Rumors
      "The Wizards are trading Anthony Davis to Golden State, reports Shams Charania of ESPN (Twitter link).",
      "Kuminga will miss three-to-four weeks, league sources tell Shams Charania of ESPN (Twitter link).",
      // Yahoo's partners
      "As was first reported by ESPN’s Shams Charania, Davis is headed to the Golden State Warriors.",
      "Per Shams Charania, Golden State sends Draymond Green, Kristaps Porziņģis and Moses Moody.",
      "ESPN’s Shams Charania was the first to report the deal. Jake Fischer, of The Stein Line, confirmed it.",
      "On Tuesday morning, shocking news came down from ESPN’s Shams Charania: the Warriors had acquired Davis.",
      // ESPN
      "The Wizards and Warriors engaged in a major trade on Tuesday -- with ESPN's Shams Charania reporting that",
      "Draymond Green was traded on Tuesday as part of a deal that sends Davis to the Warriors, per Shams Charania of ESPN.",
      // By his surname or first name alone
      "The deal includes a 2032 first, Charania reports.",
      "According to Charania, four teams were in the mix.",
    ])
      expect(creditOf(text), text).toBe("Shams Charania");
  });

  it("reads an embedded post as text, where it sits", () => {
    expect(
      creditOf(
        "BLOCKBUSTER: The Wizards are trading Anthony Davis, sources tell ESPN. pic.twitter.com/o7Xs \u2014 Shams Charania (@ShamsCharania) December 29, 2026. " +
          "This opens $42.9 million in cap space, according to Keith Smith of Spotrac.",
      ),
    ).toBe("Shams Charania");
  });

  it("takes the earliest of several", () => {
    expect(
      creditOf("Chris Haynes reports the deal is done; Shams Charania reported earlier that talks had begun."),
    ).toBe("Chris Haynes");
  });

  it("credits who broke an updated item in its oldest update", () => {
    expect(
      creditOf(
        "December 29, 3:08 pm: Lillard is available Tuesday, the Blazers confirmed. " +
          "December 29, 11:33 am: Lillard has been cleared to return, Chris Haynes reports.",
      ),
    ).toBe("Chris Haynes");
    expect(
      creditOf(
        "3:08 pm: The trade is done, Marc Stein reports. 1:29 pm: The Nuggets plan to waive DeRozan, league sources tell Sam Amick of The Athletic.",
      ),
    ).toBe("Sam Amick");
  });

  it("does not credit an insider merely named", () => {
    expect(creditOf("Shams Charania's podcast had a guest on Tuesday.")).toBeUndefined();
    expect(creditOf("Shams is on the show tonight.")).toBeUndefined();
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

describe("tiers", () => {
  it("puts Shams first, a few top insiders next, then anyone named and bare outlets", () => {
    expect(creditTier("Shams Charania")).toBe("lead");
    expect(["Marc Stein", "Jake Fischer", "Chris Haynes", "Brian Windhorst"].map(creditTier)).toEqual([
      "top",
      "top",
      "top",
      "top",
    ]);
    expect(creditTier("Kelly Iko")).toBe("reporter");
    expect(creditTier("Zack Cox")).toBe("reporter");
    expect(creditTier("ESPN")).toBe("outlet");
    expect(creditTier(undefined)).toBeUndefined();
    expect([...PUSHED_INSIDERS]).toEqual([
      "Shams Charania",
      "Marc Stein",
      "Jake Fischer",
      "Chris Haynes",
      "Brian Windhorst",
    ]);
    expect(shortName("Shams Charania")).toBe("Shams");
    expect(shortName("Marc Stein")).toBe("Marc Stein");
  });

  it("credits a top insider's byline on news of a move, not on a column", () => {
    expect(bylineCredit("Shams Charania", "trade")).toBe("Shams Charania");
    expect(bylineCredit("Shams Charania and Anthony Slater", "signing")).toBe("Shams Charania");
    expect(bylineCredit("Brian Windhorst", "other")).toBeUndefined();
    expect(bylineCredit("Kalan Hooks", "trade")).toBeUndefined();
    expect(bylineCredit(undefined, "trade")).toBeUndefined();
  });

  it("keeps the first credit, except that a bare outlet gives way to its insider", () => {
    expect(firstCredit([undefined, "Shams Charania", "Chris Haynes", "The Athletic"])).toBe("Shams Charania");
    expect(firstCredit(["ESPN", undefined, "Chris Haynes", "Shams Charania"])).toBe("Shams Charania");
    expect(firstCredit(["The Athletic", "Shams Charania"])).toBe("The Athletic");
    expect(firstCredit([undefined])).toBeUndefined();
  });
});

describe("announcedOfficially", () => {
  it("knows a team's announcement as outlets report it", () => {
    expect(announcedOfficially("Warriors Officially Acquire Anthony Davis")).toBe(true);
    expect(announcedOfficially("Spurs announce De'Aaron Fox extension")).toBe(true);
    expect(
      announcedOfficially("Davis deal", "The trade is now official. Golden State sends Green to Washington."),
    ).toBe(true);
    expect(announcedOfficially("Davis deal", "The Warriors announced that they have acquired Anthony Davis.")).toBe(
      true,
    );
  });

  it("leaves a move that isn't done yet a report", () => {
    expect(announcedOfficially("Wizards To Trade Anthony Davis To Warriors")).toBe(false);
    expect(announcedOfficially("Will the Davis trade be official before Friday?")).toBe(false);
    expect(announcedOfficially("Davis deal", "The trade can't be made official until the physicals are done.")).toBe(
      false,
    );
    expect(announcedOfficially("Jazz yet to officially open trade talks on Markkanen")).toBe(false);
  });
});

describe("moveLabel", () => {
  const move = { topic: "trade" as const, status: "report" as const };
  it("labels Shams's report as his, not a rumor", () => {
    expect(moveLabel({ ...move, firstReporter: "Shams Charania" })).toEqual({ kind: "insider", by: "Shams Charania" });
  });

  it("names other credits, and calls a report nobody is credited with a rumor", () => {
    expect(moveLabel({ ...move, firstReporter: "Marc Stein" })).toEqual({ kind: "reported", by: "Marc Stein" });
    expect(moveLabel({ ...move, firstReporter: "ESPN" })).toEqual({ kind: "reported", by: "ESPN" });
    expect(moveLabel(move)).toEqual({ kind: "rumor" });
  });

  it("says official only once ESPN lists it or the team announced it, and labels moves only", () => {
    expect(moveLabel({ ...move, status: "official", firstReporter: "Shams Charania" })).toEqual({ kind: "official" });
    expect(moveLabel({ topic: "injury", status: "official", firstReporter: "Shams Charania" })).toBeUndefined();
  });
});

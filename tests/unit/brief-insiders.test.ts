import { describe, expect, it } from "vitest";
import {
  announcedOfficially,
  bylineCredit,
  creditOf,
  creditTier,
  firstCredit,
  moveLabel,
  newsCredit,
  PUSHED_INSIDERS,
  shortName,
} from "@/features/brief/insiders";
import { topicOf } from "@/features/brief/classify";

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

describe("newsCredit", () => {
  /** An item as ingest reads it: its topic from the title and dek, its credit from the dek and the text. */
  const credit = (title: string, summary: string, text = "", html = "") =>
    newsCredit(topicOf(title, summary), [summary, text].join(" "), html);

  // Each from a real item of December 2026 that was credited to Shams Charania (news_items.reporter).
  it("credits no one for a game preview that embeds an insider's post", () => {
    expect(
      credit(
        "Nets begin four-game West Coast trip in Portland",
        "Nets look to regain momentum on the road.",
        "The Nets now head out West with an opportunity to complete a season sweep of the Portland Trail Blazers. " +
          "UPDATE: Portland Trail Blazers star Damian Lillard announces he has cleared the NBA's fitness to play panel " +
          "and will return against the Brooklyn Nets tonight. pic.twitter.com/D6toyx3bLx — Shams Charania (@ShamsCharania) December 29, 2026",
        '<blockquote class="twitter-tweet"><a href="https://x.com/ShamsCharania/status/2137966433426432296">December 29, 2026</a></blockquote>',
      ),
    ).toBeUndefined();
  });

  it("credits no one for trade ideas, landing spots and fantasy notes that cite him", () => {
    for (const [title, summary, text] of [
      [
        "Could Draymond Green find his way to the Celtics?",
        "Those 2022 Finals memories have come racing back.",
        "According to ESPN's Shams Charania, if the Wizards can't find a trade partner to re-route Draymond Green, Washington could buy out the four-time champion.",
      ],
      [
        "The Pistons should sign Draymond Green if he’s bought out",
        "Get Draymond home.",
        "Draymond Green is on his way to the nation's capital, for now. Per Shams Charania, the Golden State Warriors acquired Anthony Davis.",
      ],
      [
        "Draymond Green landing spots: Best fits after huge Anthony Davis trade",
        "The Anthony Davis trade provides a backdrop for examining Draymond Green's potential destinations.",
        "He could land with the Lakers as a free agent if he were bought out by Washington, ESPN's Shams Charania reported.",
      ],
      [
        "Dynasty Basketball Stock Watch: Baba Miller rises, Michael Porter Jr. falls",
        "DeMar DeRozan's dynasty value is fading following his pending release from Denver.",
        "DeMar DeRozan and the Denver Nuggets are parting ways via contract release, sources tell ESPN. pic.twitter.com/TZdde8TSov — Shams Charania (@ShamsCharania) December 28, 2026",
      ],
      [
        "Anthony Davis trade grades for Warriors and Wizards after blockbuster deal for Draymond Green",
        "Let’s grade the Anthony Davis trade for the Warriors and Wizards.",
        "The Warriors acquired Anthony Davis from the Washington Wizards on Tuesday, according to ESPN's Shams Charania.",
      ],
    ])
      expect(credit(title, summary, text), title).toBeUndefined();
  });

  it("still credits him for news he broke, however an outlet says so", () => {
    expect(
      credit(
        "Wolves’ Kuminga To Miss 3-4 Weeks With Shoulder Sprain",
        "Timberwolves forward Jonathan Kuminga is expected to miss three-to-four weeks after being diagnosed with an AC joint sprain in his right shoulder, league sources tell Shams Charania of ESPN (Twitter link).",
      ),
    ).toBe("Shams Charania");
    expect(
      credit(
        "Wizards To Trade Anthony Davis To Warriors",
        "The Wizards are trading Anthony Davis to Golden State, reports Shams Charania of ESPN (Twitter link).",
      ),
    ).toBe("Shams Charania");
    // News of a move that embeds his post as its source.
    expect(
      credit(
        "Nuggets Waive DeMar DeRozan",
        "The Nuggets have released DeMar DeRozan.",
        "",
        '<a href="https://x.com/ShamsCharania/status/2137627353291395558">post</a>',
      ),
    ).toBe("Shams Charania");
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

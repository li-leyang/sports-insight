import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import allTime from "../../data/players-all-time.json";
import { kindsOf, parseSentence, type Resolvers, sentences, teamsIn } from "@/features/transactions/parse";
import { type Names, noteBlocks, type Piece, renderNote } from "@/features/transactions/render";
import { dealOf, entries } from "@/features/transactions/feed";
import { eraName, playerResolver, teamResolver } from "@/features/transactions/resolve";
import { mapTransactions } from "@/lib/espn/mappers";
import { rawTransactionsResponse } from "@/lib/espn/schemas";

const year = rawTransactionsResponse.parse(
  JSON.parse(readFileSync("tests/fixtures/espn/transactions-2026.json", "utf8")),
);
const teams = (
  JSON.parse(readFileSync("tests/fixtures/espn/teams.json", "utf8")) as {
    sports: {
      leagues: { teams: { team: { id: string; location: string; name: string; abbreviation: string } }[] }[];
    }[];
  }
).sports[0].leagues[0].teams.map((t) => t.team);

const resolve: Resolvers = {
  player: playerResolver(
    [...allTime.players]
      .sort((a, b) => ((a as { to?: number }).to ?? 0) - ((b as { to?: number }).to ?? 0))
      .map((p) => ({ id: p.id, name: p.en, from: (p as { from?: number }).from, to: (p as { to?: number }).to })),
  ),
  team: teamResolver(teams),
};
const savedYear = (y: number) =>
  (
    JSON.parse(readFileSync(`data/transactions/${y}.json`, "utf8")) as {
      transactions: { date: string; team?: string; note: string }[];
    }
  ).transactions.map((t) => ({ date: t.date, teamId: t.team, note: t.note }));

/** Chinese team names as "T<id>" and players as "[name]" (or "[?name]" when unknown), to read the shape. */
const names: Names = { playerZh: () => undefined, teamZh: (id) => `T${id}` };
const show = (pieces: Piece[]) =>
  pieces
    .map((p) =>
      "text" in p ? p.text : "team" in p ? `{${p.team.name}}` : `[${p.player.id ? "" : "?"}${p.player.name}]`,
    )
    .join("");
const zh = (note: string) => show(renderNote(note, "zh", resolve, names).pieces);

describe("transaction notes", () => {
  it("split into sentences, but not at initials, suffixes or L.A.", () => {
    expect(sentences("Signed G A.J. Lawson to a 10-day contract. Waived F Jay Huff.")).toEqual([
      "Signed G A.J. Lawson to a 10-day contract",
      "Waived F Jay Huff",
    ]);
    expect(sentences("Acquired F Derrick Jones Jr. from the L.A. Clippers.")).toHaveLength(1);
  });

  it("parse most of a real year of notes", () => {
    const all = year.transactions.flatMap((t) => sentences(t.description));
    const parsed = all.filter((s) => parseSentence(s, resolve));
    expect(all.length).toBeGreaterThan(500);
    // The rest are three-team trades and front-office hires, shown in ESPN's English.
    expect(parsed.length / all.length).toBeGreaterThan(0.94);
  });

  it("read signings, with plural positions and several deals", () => {
    expect(
      parseSentence("Signed Gs Jordan Goodwin and Jalen Hood-Schifino to 10-day contracts", resolve),
    ).toMatchObject({
      verb: "signed",
      deals: [
        {
          people: [
            { name: "Jordan Goodwin", position: "G" },
            { name: "Jalen Hood-Schifino", position: "G" },
          ],
          contract: { type: "tenDay" },
        },
      ],
    });
    expect(
      parseSentence("Signed G Kendall Brown to a two-way contract and F Colby Jones to a 10-day contract", resolve),
    ).toMatchObject({
      deals: [{ contract: { type: "twoWay" } }, { contract: { type: "tenDay" } }],
    });
    expect(
      parseSentence(sentences("Signed F Jalen McDaniels to a contract for the remainder of the season")[0], resolve),
    ).toMatchObject({ deals: [{ contract: { type: "restOfSeason" } }] });
    expect(parseSentence("Signed G Caleb Love to a twpo-way contract", resolve)).toBeUndefined();
    expect(sentences("Signed G Caleb Love to a twpo-way contract").map((s) => parseSentence(s, resolve))).toMatchObject(
      [{ deals: [{ contract: { type: "twoWay" } }] }],
    );
  });

  it("read trades: players, picks, considerations and cash", () => {
    const trade = parseSentence(
      "Acquired G Kris Dunn and Fs Rui Hachimura and Derrick Jones Jr. from the L.A. Clippers in exchange for Fs Aaron Gordon and Zeke Nnaji and draft consideration",
      resolve,
    );
    expect(trade).toMatchObject({
      verb: "acquired",
      from: { id: "12" },
      get: [
        { person: { name: "Kris Dunn", position: "G" } },
        { person: { name: "Rui Hachimura", position: "F" } },
        { person: { name: "Derrick Jones Jr.", position: "F" } },
      ],
      give: [
        { person: { position: "F" } },
        { person: { name: "Zeke Nnaji", position: "F" } },
        { kind: "considerations" },
      ],
    });
    expect(
      parseSentence(
        "Acquired G Jalen Green from Phoenix for a 2027 first-round pick (via Orlando), three second-round picks and cash",
        resolve,
      ),
    ).toMatchObject({
      give: [
        { kind: "pick", year: 2027, round: 1, via: "Orlando" },
        { kind: "pick", count: 3, round: 2 },
        { kind: "cash" },
      ],
    });
    // Several teams at once stays in English.
    expect(parseSentence("Acquired F Hunter Tyson from Denver and Golden State", resolve)).toBeUndefined();
  });

  it("read conversions, G League moves, options and coaches", () => {
    expect(parseSentence("Converted G Pat Spencer's contract to a standard NBA contract", resolve)).toMatchObject({
      verb: "converted",
      people: [{ name: "Pat Spencer" }],
      contract: { type: "nba" },
    });
    expect(parseSentence("Converted the contract of G A.J. Lawson to an NBA contract", resolve)).toMatchObject({
      contract: { type: "nba" },
    });
    expect(parseSentence("Assigned C Moussa Cisse to the G League", resolve)).toEqual({
      verb: "assigned",
      people: [{ name: "Moussa Cisse", position: "C", id: expect.any(String) }],
    });
    expect(parseSentence("Recalled F Colby Jones from the Capital City Go-Go of the G League", resolve)).toMatchObject({
      verb: "recalled",
      club: "Capital City Go-Go",
    });
    expect(
      parseSentence("Exercised the third-year team options on Fs Kon Knueppel and Liam McNeeley", resolve),
    ).toMatchObject({
      verb: "option",
      year: 3,
      people: [{ position: "F" }, { position: "F" }],
    });
    expect(parseSentence("Signed head coach Charles Lee to a contract extension", resolve)).toMatchObject({
      verb: "staff",
      action: "extended",
      people: [{ name: "Charles Lee" }],
    });
  });

  it("render Chinese, with English kept for what doesn't parse", () => {
    expect(zh("Signed G Blake Wesley to a rest-of-season contract.")).toBe("与后卫[Blake Wesley]签下剩余赛季合同。");
    expect(zh("Signed F John Ukomadu to a two-way contract. Waived G Reece Beekman.")).toMatch(
      /^与前锋\[\??John Ukomadu\]签下双向合同。裁掉后卫\[\??Reece Beekman\]。$/,
    );
    expect(zh("Acquired G Dejounte Murray and a future second-round pick from New Orleans for G Jalen Green.")).toBe(
      "从{T3}得到后卫[Dejounte Murray]和未来次轮选秀权，送出后卫[Jalen Green]。",
    );
    expect(zh("Re-signed G Cason Wallace to a rookie scale extension.")).toBe(
      "与后卫[Cason Wallace]签下新秀续约合同。",
    );
    expect(zh("Fired head coach Doug Christie.")).toBe("解雇主教练[?Doug Christie]。");
    expect(zh("Named Paul Pressey and Chris Jent assistant coaches.")).toBe(
      "任命[?Paul Pressey]和[?Chris Jent]为助理教练。",
    );
    expect(zh("Hired Masai Ujiri as president and alternate governor and team spokesman.")).toBe(
      "Hired Masai Ujiri as president and alternate governor and team spokesman.",
    );
  });

  it("render English as ESPN wrote it, with known players linked", () => {
    const note = "Signed F Lamar Stevens to a 10-day contract. Waived G Johnny Davis.";
    const { pieces } = renderNote(note, "en", resolve, names);
    expect(pieces.map((p) => ("text" in p ? p.text : "player" in p ? p.player.name : "")).join("")).toBe(note);
    expect(pieces.filter((p) => "player" in p)).toHaveLength(2);
  });

  it("name the other side of a trade, parsed or not", () => {
    expect(
      teamsIn(
        "Received G Max Christie, F Anthony Davis and a 2029 first-round draft pick from the Los Angeles Lakers in exchange for Fs Luka Doncic, Maxi Kleber and Markieff Morris.",
        resolve,
      ),
    ).toEqual(["13"]);
    expect(teamsIn("Traded G Nique Clifford to Sacramento.", resolve)).toEqual(["23"]);
    expect(
      teamsIn(
        "Acquired G Ryan Nembhard from Dallas and G Luguentz Dort from Oklahoma City in a three-team trade that sent F Zaccharie Risacher to Dallas.",
        resolve,
      ).sort(),
    ).toEqual(["25", "6"]);
    expect(teamsIn("Waived F Jay Huff.", resolve)).toEqual([]);
  });

  it("have a kind for every move in them", () => {
    expect(kindsOf("Signed G A to a 10-day contract. Waived F B.")).toEqual(["signing", "release"]);
    expect(kindsOf("Waived F B. Waived G C.")).toEqual(["release"]);
    expect(kindsOf("Traded G A to Boston for cash.")).toEqual(["trade"]);
    expect(kindsOf("Assigned C A to the G League.")).toEqual(["gLeague"]);
    expect(kindsOf("Fired head coach A.")).toEqual(["staff"]);
    expect(kindsOf("Guaranteed SG A's full contract salary.")).toEqual(["other"]);
    // A three-team trade's follow-up sentence is part of the trade.
    expect(
      kindsOf("Acquired G A from Dallas in a three-team trade. Dallas received draft consideration from Atlanta."),
    ).toEqual(["trade"]);
  });

  it("read older notes: positions written out, semicolons, injuries, the D-League and staff", () => {
    const at2003 = { ...resolve, year: 2003 };
    const note =
      "Activated G Wesley Person from the ijured list; placed forward Robert Archibald on the injured list with tendinitis in his left knee.";
    expect(sentences(note)).toEqual([
      "Activated G Wesley Person from the injured list",
      "Placed F Robert Archibald on the injured list with tendinitis in his left knee",
    ]);
    expect(sentences(note).map((x) => parseSentence(x, at2003)?.verb)).toEqual(["activated", "injured"]);
    expect(kindsOf(note)).toEqual(["injury"]);
    expect(sentences("Released forwards Anthony Miller and Gabe Muoneke and guard Alex Scales.")).toEqual([
      "Released Fs Anthony Miller and Gabe Muoneke and G Alex Scales",
    ]);
    expect(
      parseSentence(
        sentences("Signed free agent guard Corey Benjamin, who had been with the Atlanta Hawks.")[0],
        at2003,
      ),
    ).toMatchObject({ verb: "signed", deals: [{ people: [{ name: "Corey Benjamin", position: "G" }] }] });
    expect(parseSentence("Assigned C Cole Aldrich to Tulsa (NBADL)", resolve)).toMatchObject({
      verb: "assigned",
      club: "Tulsa",
    });
    expect(
      parseSentence("Suspended G Bonzi Wells two games without pay for conduct detrimental to the team", at2003),
    ).toMatchObject({
      verb: "suspended",
      games: 2,
      withoutPay: true,
    });
    expect(parseSentence("Named Lon Babby president of basketball operations", resolve)).toMatchObject({
      verb: "staff",
      action: "named",
      role: "president of basketball operations",
    });
    expect(parseSentence("Fired coach Tim Floyd", resolve)).toMatchObject({ action: "fired", role: "coach" });
    expect(zh("Suspended G Bonzi Wells two games without pay for conduct detrimental to the team.")).toMatch(
      /^对后卫\[.*Bonzi Wells\]禁赛2场（停薪）。$/,
    );
  });

  it("parse most notes of every year since 2001", () => {
    for (let y = 2001; y <= 2025; y++) {
      const all = savedYear(y).flatMap((t) => sentences(t.note));
      const parsed = all.filter((x) => parseSentence(x, { ...resolve, year: y })).length / all.length;
      // ESPN's wording settled around 2021; before, notes are freer.
      expect(parsed, String(y)).toBeGreaterThan(y >= 2021 ? 0.88 : 0.65);
    }
  });

  it("put each trade's notes together, and only the same trade's", () => {
    const day = [
      {
        date: "2026-07-06",
        teamId: "25",
        note: "Acquired draft considerations from Atlanta Hawks for G Aaron Wiggins.",
      },
      {
        date: "2026-07-06",
        teamId: "8",
        note: "Acquired G Isaiah Joe from the Oklahoma City Thunder for draft considerations. Signed G Ebuka Okorie to a rookie scale contract.",
      },
      {
        date: "2026-07-06",
        teamId: "1",
        note: "Acquired G Aaron Wiggins from the Oklahoma City Thunder in exchange for draft considerations.",
      },
    ];
    const found = entries(day, resolve);
    // Thunder and Hawks noted the same trade; the Pistons' trade with the Thunder is another.
    expect(found.map((e) => e.notes.map((n) => n.teamId))).toEqual([["25", "1"], ["8"]]);
    const deal = dealOf(found[0], resolve)!;
    expect(deal.parties.map((p) => [p.team.id, p.gets.map((a) => a.kind)])).toEqual([
      ["25", ["considerations"]],
      ["1", ["person"]],
    ]);

    // The Doncic trade: Dallas's note and Utah's three-team note are one trade of three teams.
    const feb2 = savedYear(2025).filter((t) => t.date === "2025-02-02" && ["6", "26"].includes(t.teamId ?? ""));
    const merged = entries(feb2, { ...resolve, year: 2025 });
    expect(merged).toHaveLength(1);
    const three = dealOf(merged[0], { ...resolve, year: 2025 })!;
    expect(three.parties.map((p) => p.team.id).sort()).toEqual(["13", "26", "6"]);
    const lakers = three.parties.find((p) => p.team.id === "13")!;
    expect(lakers.gets.map((a) => (a.kind === "person" ? a.person.name : a.kind))).toContain("Luka Doncic");
  });

  it("read a multi-team trade and each team's side", () => {
    const blocks = noteBlocks(
      "Acquired G Ryan Nembhard from Dallas and G Luguentz Dort from Oklahoma City in a three-team trade that sent F Zaccharie Risacher to Dallas. Dallas received draft consideration from Atlanta, while Oklahoma City received draft considerations from Atlanta and Dallas.",
      "zh",
      resolve,
      names,
    );
    expect(blocks.map((b) => [b.kind, b.parsed])).toEqual([
      ["trade", true],
      ["trade", true],
      ["trade", true],
    ]);
    expect(show(blocks[0].pieces)).toBe(
      "在三方交易中从{T6}得到后卫[Ryan Nembhard]，从{T25}得到后卫[Luguentz Dort]，将前锋[Zaccharie Risacher]送至{T6}。",
    );
    expect(show(blocks[2].pieces)).toBe("{T25}从{T1}得到选秀补偿。");
  });

  it("map ESPN's response to days, newest first", () => {
    const mapped = mapTransactions(year);
    expect(mapped).toHaveLength(year.transactions.length);
    expect(mapped[0]).toMatchObject({ date: "2026-12-20", teamId: "11" });
    expect(mapped.every((t, i) => i === 0 || mapped[i - 1].date >= t.date)).toBe(true);
  });
});

describe("transaction name lookup", () => {
  const team = teamResolver(teams);
  it("finds teams by city, nickname, full name and L.A.", () => {
    expect(team("Cleveland")).toBe("5");
    expect(team("the Cleveland Cavaliers")).toBe("5");
    expect(team("Cavaliers")).toBe("5");
    expect(team("L.A. Clippers")).toBe("12");
    expect(team("Los Angeles")).toBeUndefined();
  });

  it("finds teams by their names of the time", () => {
    expect(team("New Jersey Nets", 2010)).toBe("17");
    expect(team("Seattle", 2005)).toBe("25");
    expect(team("Hornets", 2010)).toBe("3");
    expect(team("Hornets", 2020)).toBe("30");
    expect(team("Charlotte Bobcats", 2008)).toBe("30");
    expect(eraName("25", 2005)).toBe("Seattle SuperSonics");
    expect(eraName("25", 2010)).toBeUndefined();
  });

  it("finds a misspelled player among those in the league that year", () => {
    const player = playerResolver([
      { id: "1", name: "Andrew Wiggins", from: 2014 },
      { id: "2", name: "Aaron Wiggins", from: 2021 },
      { id: "3", name: "Mitchell Wiggins", from: 1983, to: 1990 },
    ]);
    expect(player("Andres Wiggins", 2026)).toBe("1");
    expect(player("Aron Wiggins", 2026)).toBe("2");
    // Someone else entirely stays unknown, and so does a name close to two players.
    expect(player("Andres Wiggins", 1985)).toBeUndefined();
    expect(player("Andrew Wiggles", 2026)).toBe("1");
    expect(player("Someone Wiggins", 2026)).toBeUndefined();
  });

  it("finds players with or without suffixes and initials' periods", () => {
    const player = playerResolver([
      { id: "1", name: "Kevin Porter Jr." },
      { id: "2", name: "AJ Johnson" },
      { id: "3", name: "Luka Dončić" },
    ]);
    expect(player("Kevin Porter")).toBe("1");
    expect(player("A.J. Johnson")).toBe("2");
    expect(player("Luka Doncic")).toBe("3");
    expect(player("Someone Else")).toBeUndefined();
  });
});

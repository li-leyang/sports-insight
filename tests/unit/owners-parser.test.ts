import { describe, expect, it } from "vitest";
import { noteKey, parseOwners } from "../../scripts/lib/owners.mjs";

const summary = (field: string) =>
  parseOwners(field).owners.map((o: { name: string; note?: string; via?: { name: string } }) =>
    [o.name, o.note, o.via?.name].filter(Boolean).join(" / "),
  );

describe("noteKey", () => {
  it("maps stakes and roles to stable keys and keeps percentages", () => {
    expect(noteKey("majority")).toBe("majority");
    expect(noteKey("Owner/Governor")).toBe("governor");
    expect(noteKey("Chairman and CEO")).toBe("chairmanCeo");
    expect(noteKey("69%")).toBe("69%");
    expect(noteKey("something new")).toBeUndefined();
  });
});

describe("parseOwners", () => {
  it("reads one owner, dropping references and comments", () => {
    expect(summary("[[Tom Gores]]<ref>{{cite web|title=x|url=y}}</ref><!-- note -->")).toEqual(["Tom Gores"]);
  });

  it("shares a note across people joined by & and commas, and keeps adjacent links apart", () => {
    expect(
      summary(
        "[[Gabe Plotkin]] & [[Rick Schnall]] (majority)<br />[[Eric Church]], [[J. Cole]], and [[Michael Jordan]] (minority)",
      ),
    ).toEqual([
      "Gabe Plotkin / majority",
      "Rick Schnall / majority",
      "Eric Church / minority",
      "J. Cole / minority",
      "Michael Jordan / minority",
    ]);
    expect(summary("[[Tony Ressler]] [[Jami Gertz]]")).toEqual(["Tony Ressler", "Jami Gertz"]);
  });

  it("reads bullet lists, percentages, and first-name links", () => {
    expect(summary("{{ubl|[[Dan Gilbert]] (majority)|[[Gary Gilbert]] (minority)}}")).toEqual([
      "Dan Gilbert / majority",
      "Gary Gilbert / minority",
    ]);
    expect(summary("[[Patrick Dumont]] (69%) <br /> Mary Stanton (4%)")).toEqual([
      "Patrick Dumont / 69%",
      "Mary Stanton / 4%",
    ]);
    expect(summary("[[Mat Ishbia|Mat]] and [[Justin Ishbia]]")).toEqual(["Mat Ishbia", "Justin Ishbia"]);
  });

  it("puts the person behind a company in its own row, with the company as the way they hold the team", () => {
    expect(summary("[[Kroenke Sports & Entertainment]] ([[Stan Kroenke]], Owner/Governor)")).toEqual([
      "Stan Kroenke / governor / Kroenke Sports & Entertainment",
    ]);
    expect(summary("Memphis Basketball, LLC ([[Robert Pera]], Chairman and Controlling Owner)")).toEqual([
      "Robert Pera / chairman / Memphis Basketball, LLC",
    ]);
    expect(summary("[[RDV Sports, Inc.]]<br />([[Dan DeVos]], chairman)")).toEqual([
      "Dan DeVos / chairman / RDV Sports, Inc.",
    ]);
    expect(
      summary("{{ubl|[[Harris Blitzer Sports & Entertainment]]|([[Josh Harris]] and [[David Blitzer]])}}"),
    ).toEqual([
      "Josh Harris / Harris Blitzer Sports & Entertainment",
      "David Blitzer / Harris Blitzer Sports & Entertainment",
    ]);
  });

  it("keeps a company with no named person as the owner, and marks it an organization", () => {
    const { owners } = parseOwners("[[Maple Leaf Sports & Entertainment]]");
    expect(owners).toMatchObject([{ name: "Maple Leaf Sports & Entertainment", kind: "org" }]);
  });

  it("flags a pending sale noted in a reference", () => {
    const field = '[[Mark Walter]] (majority)<ref group="Note">The team is in the process of being sold.</ref>';
    expect(parseOwners(field).pendingSale).toBe(true);
    expect(parseOwners("[[Mark Walter]]").pendingSale).toBe(false);
  });

  it("stops on a field with no owners, so a new shape gets handled", () => {
    expect(() => parseOwners("")).toThrow();
    expect(() => parseOwners("<!-- vacant -->")).toThrow();
  });
});

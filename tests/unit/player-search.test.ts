import { describe, expect, it } from "vitest";
import { searchEntries, type SearchEntry } from "@/features/players/search";
import { normalizeName } from "@/i18n/names";

const player = (id: string, name: string, fame?: number, zh?: string): SearchEntry => ({
  kind: "player",
  id,
  label: name,
  detail: "",
  fame,
  keys: [name, zh]
    .filter(Boolean)
    .map((k) => normalizeName(k!))
    .join(" | "),
});

describe("player search", () => {
  const entries = [
    player("1", "jordan poole", 20, "乔丹·普尔"),
    player("1035", "michael jordan", 142, "迈克尔·乔丹"),
    player("3", "jordan clarkson", 25),
    player("4", "deandre jordan", 30),
  ];

  it("puts the most famous first among equally good matches", () => {
    expect(searchEntries(entries, "jordan").map((e) => e.id)).toEqual(["1035", "4", "3", "1"]);
  });

  it("still prefers a word that starts with the query", () => {
    expect(searchEntries([player("9", "kareem abdul jabbar", 87), player("10", "dejordan x", 1)], "jordan")[0].id).toBe(
      "10",
    );
  });

  it("finds Chinese names", () => {
    expect(searchEntries(entries, "乔丹").map((e) => e.id)).toEqual(["1035", "1"]);
  });
});

import { describe, expect, it } from "vitest";
import {
  groupByKind,
  matchesNote,
  noteSchema,
  type PlayerNote,
  sourceHost,
  toNote,
} from "@/features/player-notes/model";

const form = (over: Record<string, string> = {}) => ({
  id: "",
  player_id: "3112335",
  kind: "likes",
  body: "  Loves fishing in the offseason  ",
  noted_on: "2026-12-30",
  source_url: "",
  ...over,
});

const note = (over: Partial<PlayerNote> = {}): PlayerNote => ({
  id: "n1",
  playerId: "3112335",
  kind: "likes",
  body: "Loves fishing",
  notedOn: "2026-12-30",
  updatedAt: "2026-12-30T10:00:00.000Z",
  ...over,
});

describe("the note form", () => {
  it("takes a note, trimmed, with no source as null", () => {
    expect(noteSchema.parse(form())).toEqual({
      id: "",
      player_id: "3112335",
      kind: "likes",
      body: "Loves fishing in the offseason",
      noted_on: "2026-12-30",
      source_url: null,
    });
  });

  it("takes every kind, and an http(s) source link", () => {
    for (const kind of ["likes", "avoid", "background", "gossip", "interview_tips"])
      expect(noteSchema.safeParse(form({ kind })).success).toBe(true);
    expect(noteSchema.parse(form({ source_url: " https://www.espn.com/nba/story " })).source_url).toBe(
      "https://www.espn.com/nba/story",
    );
  });

  it("refuses an empty or too long note, another kind, a bad day, a bad id and a link that isn't http(s)", () => {
    const bad = [
      form({ body: "   " }),
      form({ body: "x".repeat(2001) }),
      form({ kind: "rumor" }),
      form({ noted_on: "2026-02-30" }),
      form({ noted_on: "30/12/2026" }),
      form({ player_id: "abc" }),
      form({ id: "not-a-uuid" }),
      form({ source_url: "javascript:alert(1)" }),
      form({ source_url: "espn.com/story" }),
      form({ source_url: "https://espn.com/a story" }),
    ];
    for (const input of bad) expect(noteSchema.safeParse(input).success, JSON.stringify(input)).toBe(false);
  });
});

describe("stored notes", () => {
  it("map to the app's shape, and a row of an unknown kind is left out", () => {
    const row = {
      id: "n1",
      player_id: "1",
      kind: "avoid",
      body: "His trade request",
      noted_on: "2026-12-01",
      source_url: null,
      updated_at: "2026-12-01T00:00:00Z",
    };
    expect(toNote(row)).toEqual({
      id: "n1",
      playerId: "1",
      kind: "avoid",
      body: "His trade request",
      notedOn: "2026-12-01",
      sourceUrl: undefined,
      updatedAt: "2026-12-01T00:00:00Z",
    });
    expect(toNote({ ...row, kind: "other" })).toBeUndefined();
  });

  it("group by kind in the page's order, newest first, without empty kinds", () => {
    const groups = groupByKind([
      note({ id: "a", kind: "interview_tips" }),
      note({ id: "b", kind: "likes", notedOn: "2026-11-01" }),
      note({ id: "c", kind: "likes", notedOn: "2026-12-01" }),
      note({ id: "d", kind: "likes", notedOn: "2026-12-01", updatedAt: "2026-12-31T00:00:00Z" }),
    ]);
    expect(groups.map((g) => [g.kind, g.notes.map((n) => n.id)])).toEqual([
      ["likes", ["d", "c", "b"]],
      ["interview_tips", ["a"]],
    ]);
  });
});

describe("searching notes", () => {
  const names = ["Giannis Antetokounmpo", "扬尼斯·阿德托昆博"];

  it("matches the text, the link and the player's names in either language, case and accents aside", () => {
    const n = note({ body: "Loves Café con leche", sourceUrl: "https://www.espn.com/story/1" });
    expect(matchesNote(n, "", names)).toBe(true);
    expect(matchesNote(n, "cafe", names)).toBe(true);
    expect(matchesNote(n, "espn", names)).toBe(true);
    expect(matchesNote(n, "giannis", names)).toBe(true);
    expect(matchesNote(n, "阿德托昆博", names)).toBe(true);
    expect(matchesNote(n, "giannis fishing", names)).toBe(false);
    expect(matchesNote(n, "LeBron", names)).toBe(false);
  });

  it("finds Chinese words inside Chinese text", () => {
    expect(matchesNote(note({ body: "他很喜欢钓鱼和烧烤" }), "钓鱼", [])).toBe(true);
  });
});

describe("source links", () => {
  it("show their host without www", () => {
    expect(sourceHost("https://www.nytimes.com/athletic/123")).toBe("nytimes.com");
    expect(sourceHost("not a url")).toBe("not a url");
  });
});

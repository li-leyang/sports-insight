import { describe, expect, it } from "vitest";
import { groupTakes, linkAt } from "@/features/brief/takes/group";
import type { StoredTake } from "@/features/brief/takes/schema";

const take = (at: number, speaker?: string): StoredTake => ({
  ...(speaker && { speaker }),
  players: [],
  teams: [],
  names: [],
  zh: "观点",
  en: "A take.",
  at,
  strong: false,
  check: "quote",
});

const digest = (episodeId: string, source: string, publishedAt: string, takes: StoredTake[]) => ({
  episodeId,
  source,
  publishedAt,
  takes,
});

const SHOWS: Record<string, string> = { "first-take": "First Take", "hoop-collective": "The Hoop Collective" };

describe("grouping takes by who said them", () => {
  const digests = [
    digest("ft:1", "first-take", "2026-12-28T16:00:00Z", [
      take(900, "Stephen A. Smith"),
      take(300, "Monica McNutt"),
      take(100),
    ]),
    digest("hc:1", "hoop-collective", "2026-12-28T10:00:00Z", [
      take(1779, "Tim MacMahon"),
      take(218, "Brian Windhorst"),
    ]),
    digest("ft:0", "first-take", "2026-12-24T16:00:00Z", [
      take(1115, "Stephen A. Smith"),
      take(1185, "Stephen A. Smith"),
    ]),
  ];

  it("puts Stephen A. Smith and Brian Windhorst first, then whoever spoke most recently", () => {
    const groups = groupTakes(digests, (s) => SHOWS[s], { people: 10, perPerson: 10 });
    expect(groups.map((g) => g.person)).toEqual([
      "Stephen A. Smith",
      "Brian Windhorst",
      "Monica McNutt",
      "First Take",
      "Tim MacMahon",
    ]);
    expect(groups.map((g) => g.featured)).toEqual([true, true, false, false, false]);
  });

  it("credits the show when the speaker isn't clear, and lists a person's newest episode first", () => {
    const groups = groupTakes(digests, (s) => SHOWS[s], { people: 10, perPerson: 10 });
    expect(groups[0].takes.map((t) => `${t.digest.episodeId}@${t.take.at}`)).toEqual([
      "ft:1@900",
      "ft:0@1115",
      "ft:0@1185",
    ]);
    expect(groups.find((g) => g.person === "First Take")?.takes.map((t) => t.take.at)).toEqual([100]);
  });

  it("keeps to the number of people and takes asked for", () => {
    const groups = groupTakes(digests, (s) => SHOWS[s], { people: 2, perPerson: 1 });
    expect(groups.map((g) => [g.person, g.takes.length])).toEqual([
      ["Stephen A. Smith", 1],
      ["Brian Windhorst", 1],
    ]);
    expect(groupTakes([], (s) => s, { people: 4, perPerson: 2 })).toEqual([]);
  });

  it("links to the episode at the take's moment", () => {
    expect(linkAt("https://traffic.megaphone.fm/ESP4722919063.mp3?updated=1", 218)).toBe(
      "https://traffic.megaphone.fm/ESP4722919063.mp3?updated=1#t=218",
    );
    expect(linkAt("https://example.com/a.mp3#t=5", 60)).toBe("https://example.com/a.mp3#t=60");
  });
});

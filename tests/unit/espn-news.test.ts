import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mapArticle, mapInjuries, mapNews } from "@/lib/espn/news-mappers";
import { rawArticleResponse, rawInjuriesResponse, rawNewsResponse } from "@/lib/espn/schemas";

// Trimmed copies of ESPN's answers on 28 December 2026.
const fixture = (name: string) => JSON.parse(readFileSync(`tests/fixtures/brief/${name}`, "utf8"));

describe("mapNews", () => {
  const news = mapNews(rawNewsResponse.parse(fixture("espn-news.json")));

  it("maps recaps with their game and teams", () => {
    expect(news[0]).toMatchObject({
      id: "50906845",
      type: "Recap",
      headline: "Booker scores 32, Suns hold off Curry-less Warriors 110-107",
      premium: false,
      teams: ["21", "9"],
      gameId: "401910209",
      url: "https://www.espn.com/nba/recap?gameId=401910209",
    });
  });

  it("keeps NBA athletes and lowercases topics", () => {
    expect(news[2]).toMatchObject({
      type: "Media",
      athletes: ["4251", "3908809", "4432158", "4066354"],
      topics: ["fantasy", "nba highlight"],
    });
  });

  it("drops another league's tags and the leading dash of a description", () => {
    const raw = fixture("espn-news.json");
    raw.articles = [
      {
        ...raw.articles[0],
        description: "— The Suns won again.",
        categories: [
          { type: "team", teamId: 9, sportId: 46 },
          { type: "team", teamId: 17, sportId: 59 },
        ],
      },
    ];
    const [a] = mapNews(rawNewsResponse.parse(raw));
    expect(a.description).toBe("The Suns won again.");
    expect(a.teams).toEqual(["9"]);
  });

  it("rejects a changed shape", () => {
    expect(() => rawNewsResponse.parse({ headlines: [] })).toThrow();
  });
});

describe("mapArticle", () => {
  it("reads a free story's text as paragraphs, without the embeds", () => {
    const a = mapArticle(rawArticleResponse.parse(fixture("espn-article.json")));
    expect(a).toMatchObject({ id: "50905088", byline: "Anthony Slater", premium: false });
    const paragraphs = a.text.split("\n\n");
    expect(paragraphs).toHaveLength(9);
    expect(paragraphs[0]).toMatch(/^The Golden State Warriors consider star guard Stephen Curry day-to-day/);
    expect(a.text).not.toMatch(/<|\[video/);
  });
});

describe("mapInjuries", () => {
  it("maps each listed player with his team, status, injury and return date", () => {
    const rows = mapInjuries(rawInjuriesResponse.parse(fixture("espn-injuries.json")));
    expect(rows[0]).toEqual({
      playerId: "4712863",
      teamId: "1",
      name: "Mouhamed Gueye",
      status: "Out",
      injury: "Foot",
      detail: "Fracture",
      side: "Left",
      returnDate: "2027-01-11",
      comment:
        "Gueye (foot) will be re-evaluated in approximately two weeks, Brad Rowland of the Locked On Podcast Network reports.",
      date: "2026-12-28T23:11:00.000Z",
    });
    expect(rows.map((r) => r.teamId)).toEqual(["1", "1", "1", "17"]);
  });
});

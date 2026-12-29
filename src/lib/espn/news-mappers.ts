/**
 * ESPN's news, story and injury JSON mapped to domain types. Pure, unit tested in tests/unit/espn-news.test.ts.
 */
import type { z } from "zod";
import { plainText } from "@/lib/feeds/parse";
import type { ArticleText, InjuryReport, NewsArticle } from "@/lib/nba/types";
import type { rawArticleResponse, rawInjuriesResponse, rawNewsResponse } from "./schemas";

/** ESPN's league id for the NBA; news categories also name WNBA and college teams. */
const NBA = 46;

const https = (url?: string) => (url && /^https?:\/\//.test(url) ? url.replace(/^http:/, "https:") : undefined);

export function mapNews(raw: z.infer<typeof rawNewsResponse>): NewsArticle[] {
  return raw.articles.map((a) => {
    const of = (type: string) => a.categories.filter((c) => c.type === type);
    const nba = (c: { leagueId?: number; sportId?: number }) => c.sportId === undefined || c.sportId === NBA;
    const ids = (list: (string | undefined)[]) => [...new Set(list.filter((x): x is string => Boolean(x)))];
    return {
      id: a.id,
      type: a.type,
      headline: a.headline.trim(),
      description: a.description?.replace(/^\s*[\u2014-]\s*/, "").trim() || undefined,
      published: new Date(a.published).toISOString(),
      premium: a.premium,
      byline: a.byline?.trim() || undefined,
      url: https(a.links?.web?.href),
      athletes: ids(
        of("athlete")
          .filter(nba)
          .map((c) => c.athleteId),
      ),
      teams: ids(
        of("team")
          .filter(nba)
          .map((c) => c.teamId),
      ),
      gameId: of("event")[0]?.eventId,
      topics: ids(of("topic").map((c) => c.description?.toLowerCase())),
    };
  });
}

/** A story's text: paragraphs as plain text, separated by blank lines. */
export function mapArticle(raw: z.infer<typeof rawArticleResponse>): ArticleText {
  const story = raw.headlines[0];
  const paragraphs = story.story
    .split(/<\/p>|<br\s*\/?>\s*<br\s*\/?>/i)
    .map((p) => plainText(p))
    // ESPN embeds videos and photo credits as bracketed placeholders, e.g. "[video 1]".
    .filter((p) => p && !/^\[[^\]]*\]$/.test(p));
  return {
    id: story.id,
    byline: story.byline?.trim() || undefined,
    premium: story.premium,
    text: paragraphs.join("\n\n"),
  };
}

/** "https://www.espn.com/nba/player/_/id/4712863/mouhamed-gueye" -> "4712863". */
const playerIdOf = (links: { href: string }[]) =>
  links.map((l) => /\/player\/_\/id\/(\d+)/.exec(l.href)?.[1]).find(Boolean);

export function mapInjuries(raw: z.infer<typeof rawInjuriesResponse>): InjuryReport[] {
  return raw.injuries.flatMap((team) =>
    team.injuries.flatMap((i): InjuryReport[] => {
      const playerId = playerIdOf(i.athlete.links);
      if (!playerId) return [];
      return [
        {
          playerId,
          teamId: i.athlete.team?.id ?? team.id,
          name: i.athlete.displayName,
          status: i.status,
          injury: i.details?.type,
          detail: i.details?.detail,
          side: i.details?.side,
          returnDate: /^\d{4}-\d{2}-\d{2}$/.test(i.details?.returnDate ?? "") ? i.details?.returnDate : undefined,
          comment: i.shortComment?.trim() || undefined,
          date: i.date ? new Date(i.date).toISOString() : undefined,
        },
      ];
    }),
  );
}

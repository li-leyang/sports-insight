/**
 * How high a story goes in the brief. Pure, unit tested in tests/unit/brief-rank.test.ts.
 *
 * Stored score = kind + fame + outlets + source weight + heat, worked out when the stories are made. The page adds
 * the reader's boost (teams in the games she covers in the next three days) and halves it every 12 hours of age,
 * so the order is fresh on every load without recomputing the stories.
 */
import type { Heat, NewsItem, Story } from "./model";

export interface RankContext {
  /** Wikipedia editions with an article on the player (src/features/players/all-time.ts): how famous he is. */
  fame: (playerId: string) => number;
  weight: (source: string) => number;
  /** How much the players and teams are on the hot lists right now. */
  heat: (players: string[], teams: string[]) => Heat;
  /** Teams playing in the next 24 hours: an injury change for them matters tonight. */
  playingSoon: Set<string>;
}

/** A player this famous is a star: his injuries lead, and his news is pushed. */
export const STAR_FAME = 40;

export function kindScore(story: Pick<Story, "topic" | "status" | "players" | "teams">, ctx: RankContext): number {
  switch (story.topic) {
    case "trade":
      return story.status === "official" ? 10 : 8;
    case "injury": {
      const star = story.players.slice(0, 1).some((p) => ctx.fame(p) >= STAR_FAME);
      const tonight = story.teams.some((t) => ctx.playingSoon.has(t));
      return star || tonight ? 8 : 4;
    }
    case "signing":
    case "release":
    case "extension":
    case "suspension":
      return 5;
    case "offcourt":
      return 4;
    case "game":
      return 3;
    default:
      return 2;
  }
}

export function storyScore(
  story: Omit<Story, "score" | "heat">,
  items: NewsItem[],
  ctx: RankContext,
): { score: number; heat: Heat } {
  const fame = Math.max(0, ...story.players.slice(0, 2).map(ctx.fame));
  const heat = ctx.heat(story.players.slice(0, 3), story.teams.slice(0, 2));
  const weight = Math.max(1, ...items.map((i) => ctx.weight(i.source)));
  const score =
    kindScore(story, ctx) +
    Math.min(3, fame / 25) +
    1.5 * Math.log2(Math.max(1, story.outlets)) +
    0.4 * weight +
    Math.min(3, 0.75 * (heat.zh ?? 0)) +
    Math.min(1.5, 0.75 * (heat.x ?? 0));
  return { score: Math.round(score * 100) / 100, heat };
}

const HALF_LIFE = 12 * 3_600_000;
/** Added for a story about a team in one of her games in the next three days. */
export const MY_GAMES_BOOST = 3;

/** The rank the page sorts by: the stored score with her boost, halved every 12 hours since the story last moved. */
export function liveScore(
  story: Pick<Story, "score" | "teams" | "lastAt">,
  now: number,
  myTeams: ReadonlySet<string>,
): number {
  const boost = story.teams.some((t) => myTeams.has(t)) ? MY_GAMES_BOOST : 0;
  const age = Math.max(0, now - new Date(story.lastAt).getTime());
  return (story.score + boost) * 0.5 ** (age / HALF_LIFE);
}

/**
 * The stories in the order Today shows them to her, highest first: the stored rank with her boost, decayed with
 * age. A lone roundup or column (an "other" story only one outlet has) isn't news of the day.
 */
export function rankForReader<T extends Pick<Story, "score" | "teams" | "lastAt" | "topic" | "outlets">>(
  stories: T[],
  now: number,
  myTeams: ReadonlySet<string>,
): T[] {
  return stories
    .filter((s) => !(s.topic === "other" && s.outlets < 2))
    .map((s) => ({ s, rank: liveScore(s, now, myTeams) }))
    .sort((a, b) => b.rank - a.rank)
    .map((x) => x.s);
}

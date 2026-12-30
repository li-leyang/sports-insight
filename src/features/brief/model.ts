/**
 * The brief's data, as stored (supabase/migrations/0015_daily_brief.sql) and as the pure steps pass it along:
 * items from the sources, the stories they make, the injury list and its changes, last night's lines, episodes.
 */

type ItemKind = "news" | "recap" | "preview" | "video" | "transaction" | "injury";

export type Topic =
  "trade" | "signing" | "release" | "extension" | "injury" | "suspension" | "offcourt" | "game" | "other";

/** Roster moves: a report of one stays a report until ESPN's transactions list it. */
export const MOVES: readonly Topic[] = ["trade", "signing", "release", "extension"];

export interface NewsItem {
  id: string;
  source: string;
  kind: ItemKind;
  topic: Topic;
  title: string;
  summary?: string;
  url?: string;
  /** ISO. */
  publishedAt: string;
  byline?: string;
  /** Who broke it, when the item credits someone. */
  reporter?: string;
  paywalled?: boolean;
  /** ESPN ids, most important first. */
  players: string[];
  teams: string[];
  gameId?: string;
  /** A free ESPN story's text; for a transaction, ESPN's notes as JSON (see transactionNotes). */
  body?: string;
  /** Its title and a short summary in Chinese, machine translated once by the news job (translate.ts). */
  zh?: ItemTranslation;
}

export interface ItemTranslation {
  title: string;
  /** One or two sentences; none when the item says no more than its title. */
  summary?: string;
  /** The model that translated it. */
  model: string;
}

type StoryStatus = "report" | "official";

/** The element id of a story in a list: a notification about it opens News at it. */
export const storyAnchor = (id: string) => `story-${id.replace(/[^A-Za-z0-9_-]/g, "_")}`;

export interface Story {
  /** Its first item's id: stays put as later items join. */
  id: string;
  topic: Topic;
  status: StoryStatus;
  headlineId: string;
  players: string[];
  teams: string[];
  gameId?: string;
  firstAt: string;
  lastAt: string;
  firstReporter?: string;
  /** Distinct outlets (sources) among its items. */
  outlets: number;
  /** Rank before the reader's boosts and the age decay. */
  score: number;
  heat: Heat;
  items: string[];
}

/** How much the story's players and teams are talked about right now, from the Trending hot lists. */
export interface Heat {
  /** Entries on the Chinese lists (Hupu, Douyin, Baidu, Toutiao, Bilibili). */
  zh?: number;
  /** Entries on X's US trends. */
  x?: number;
}

export interface InjuryRow {
  playerId: string;
  teamId: string;
  name: string;
  status: string;
  injury?: string;
  detail?: string;
  side?: string;
  returnDate?: string;
  comment?: string;
  reportedAt?: string;
}

export interface InjuryChange {
  playerId: string;
  teamId: string;
  name: string;
  /** Undefined when newly listed. */
  from?: string;
  /** Undefined when off the list (cleared to play). */
  to?: string;
  injury?: string;
  comment?: string;
  /** ISO. */
  at: string;
}

export interface Performance {
  gameId: string;
  playerId: string;
  teamId: string;
  opponentId: string;
  playedAt: string;
  line: PerformanceLine;
  gameScore: number;
  flags: PerformanceFlag[];
}

interface PerformanceLine {
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  ftm: number;
  fta: number;
  tov: number;
  min: number;
  /** The game: the player's team's score first. */
  score: [number, number];
  won: boolean;
}

export type PerformanceFlag =
  "50pts" | "40pts" | "tripleDouble" | "20-20" | "seasonHigh" | "careerHigh" | "efficient" | "fiveByFive";

export interface MediaEpisode {
  id: string;
  source: string;
  kind: "podcast" | "video";
  title: string;
  url: string;
  publishedAt: string;
  durationSeconds?: number;
  players: string[];
  teams: string[];
}

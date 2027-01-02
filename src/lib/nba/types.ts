/**
 * NBA domain types shared by every feature.
 * These never mirror a provider's raw JSON; adapters (see `src/lib/espn`) map into them.
 */

type TeamId = string;
type PlayerId = string;
type GameId = string;

interface Venue {
  name: string;
  city: string;
  /** State or province code, e.g. "CA" or "ON". */
  region?: string;
  /** Only resolved for neutral-site games, where the home team's arena doesn't apply. */
  location?: { lat: number; lon: number; timeZone: string };
}

export interface Team {
  id: TeamId;
  abbreviation: string;
  /** Full name, e.g. "Los Angeles Lakers". */
  name: string;
  /** Nickname, e.g. "Lakers". */
  shortName: string;
  location: string;
  /** Hex color without "#". */
  color: string;
  alternateColor: string;
  logo: string;
  logoDark?: string;
}

export interface WinLoss {
  wins: number;
  losses: number;
  /** Display form, e.g. "23-8". */
  summary: string;
}

export interface TeamDetail extends Team {
  venue?: Venue;
  record?: { overall: WinLoss; home?: WinLoss; road?: WinLoss };
}

/** A team's place in this season's standings. */
export interface TeamRank {
  conference: "east" | "west";
  /** Playoff seed, 1-15. */
  conferenceRank: number;
  /** English division name, e.g. "Pacific". */
  division: string;
  divisionRank: number;
}

interface StandingRow {
  team: Team;
  seed: number;
  wins: number;
  losses: number;
  winPercent: string;
  gamesBehind: string;
  streak: string;
  lastTen: string;
}

export interface Standings {
  conferences: { name: string; rows: StandingRow[] }[];
}

interface SalaryYear {
  /** Season end year, e.g. 2027 for the 2026-27 season. */
  seasonYear: number;
  salary: number;
}

export interface Contract {
  /** Current season salary in USD. */
  salary: number;
  seasonYear: number;
  /** Seasons left including the current one. */
  yearsRemaining: number;
  /** Salary history, newest first, including the current season. */
  history: SalaryYear[];
}

export interface PlayerSummary {
  id: PlayerId;
  name: string;
  firstName: string;
  lastName: string;
  jersey?: string;
  position?: string;
  headshot?: string;
  teamId?: TeamId;
  age?: number;
  /** `YYYY-MM-DD`. */
  birthDate?: string;
  height?: string;
  weight?: string;
  birthPlace?: string;
  college?: string;
  /** Number of completed NBA seasons. */
  experienceYears?: number;
  /** e.g. "Out", "Day-To-Day". Absent when healthy. */
  injuryStatus?: string;
  contract?: Contract;
}

/** Statistic labels keyed by a stable name, with display values. */
export interface StatLine {
  gamesPlayed?: string;
  gamesStarted?: string;
  minutes?: string;
  points?: string;
  rebounds?: string;
  assists?: string;
  steals?: string;
  blocks?: string;
  turnovers?: string;
  fieldGoalPct?: string;
  threePointPct?: string;
  freeThrowPct?: string;
  /** Made-attempted, e.g. "8.5-16.8" per game or "6-13" in one game. */
  fieldGoals?: string;
  threePointers?: string;
  freeThrows?: string;
  offensiveRebounds?: string;
  defensiveRebounds?: string;
  fouls?: string;
  doubleDoubles?: string;
  tripleDoubles?: string;
  assistTurnoverRatio?: string;
  technicalFouls?: string;
  flagrantFouls?: string;
  ejections?: string;
}

/** One row of a player's season-by-season averages. */
export interface SeasonRow {
  /** e.g. "2024-25". */
  season: string;
  /** Season end year, e.g. 2025. */
  seasonYear: number;
  /** Absent on the combined row of a season split between teams. `name` is the team's name that season. */
  team?: { id: TeamId; abbreviation: string; name?: string };
  stats: StatLine;
}

export type SplitGroup = "venue" | "result" | "month" | "opponent";

/** Averages over a subset of this season's games, e.g. home games or games against one team. */
export interface SplitRow {
  group: SplitGroup;
  /** Stable key: "home", "road", "wins", "losses", a month name like "november", "preAllStar"/"postAllStar", or an opponent team id. */
  key: string;
  /** ESPN's English label, used when no translation applies. */
  label: string;
  stats: StatLine;
}

export interface PlayerGame {
  gameId: GameId;
  date: string;
  /** "vs" for home, "@" for away. */
  atVs: "vs" | "@";
  opponent: { id: TeamId; abbreviation: string; name: string; logo?: string };
  result?: "W" | "L";
  score?: string;
  /** ESPN's note on a special game, e.g. "NBA Cup Championship" (which doesn't count in the season's stats). */
  note?: string;
  stats: StatLine;
}

export interface NewsItem {
  id: string;
  headline: string;
  description?: string;
  published: string;
  url?: string;
  image?: string;
}

/** A career line: per-game averages and totals, for the regular season or the playoffs. */
interface CareerLine {
  averages: StatLine;
  totals: StatLine;
}

/** His regular seasons with one franchise (every stint together). */
export interface TeamCareer {
  teamId: TeamId;
  /** The team's names over those seasons, oldest first, e.g. "Seattle SuperSonics", "Oklahoma City Thunder". */
  names: string[];
  /** Season end years, first and last. */
  firstSeason: number;
  lastSeason: number;
  /** How many seasons he played for the team. */
  seasons: number;
  averages: StatLine;
  totals: StatLine;
}

/** A player's career, regular season and playoffs, and his regular seasons team by team. */
export interface CareerStats {
  regular?: CareerLine;
  playoffs?: CareerLine;
  byTeam: TeamCareer[];
}

/** The stats career highs are kept for. */
export type HighStat = "points" | "rebounds" | "assists" | "steals" | "blocks" | "threesMade";

/** His best game in a stat: the most recent of those with the value, and how many games reached it. */
export interface CareerHigh {
  stat: HighStat;
  value: number;
  /** Games with this value. */
  times: number;
  game: PlayerGame & { seasonYear: number };
}

export interface CareerHighs {
  regular: CareerHigh[];
  playoffs: CareerHigh[];
}

export interface PlayerDetail extends PlayerSummary {
  team?: Team;
  draft?: DraftInfo;
  debutYear?: number;
  experienceLabel?: string;
  /** ISO date, `YYYY-MM-DD`. */
  birthDate?: string;
  /** ISO date, `YYYY-MM-DD`, for players who have died. */
  deathDate?: string;
  /** ESPN's citizenship, in English ("Serbia", "USA"); only some players have it. */
  citizenship?: string;
  seasonLabel?: string;
  season?: StatLine;
  career?: StatLine;
  /** On an NBA roster now; former players (retired, or playing elsewhere) are not. */
  active: boolean;
  /** Career regular-season averages per game, from ESPN's season-by-season stats (about 1980 on). */
  careerAverages?: StatLine;
  /** Career regular-season totals: points, rebounds, double-doubles, technical fouls and so on. */
  careerTotals?: StatLine;
  /** This season's games, newest first. */
  recentGames: PlayerGame[];
  /** Season-by-season averages, oldest first. */
  seasons: SeasonRow[];
  /** This season's splits. */
  splits: SplitRow[];
  news: NewsItem[];
  /** Latest scouting/injury note, useful as an interview hook. */
  latestNote?: { headline: string; story?: string };
  /** ESPN's award list: English name and season end years, oldest first. */
  awards: { name: string; seasons: number[] }[];
}

export type GameState = "pre" | "in" | "post";

export interface GameSide {
  team: Pick<Team, "id" | "abbreviation" | "name" | "shortName" | "logo">;
  score?: number;
  winner?: boolean;
}

export interface Game {
  id: GameId;
  /** ISO start time (UTC). */
  date: string;
  name: string;
  state: GameState;
  statusDetail: string;
  /** While on and after: the quarter, 5 and up for overtimes. */
  period?: number;
  /** The game clock in the period, e.g. "5:21"; "0.0" between periods. */
  clock?: string;
  home: GameSide;
  away: GameSide;
  venue?: Venue;
  /** Played away from both teams' arenas, e.g. a game in Paris or the NBA Cup final. */
  neutralSite: boolean;
  /** ESPN's game note, e.g. "NBA Cup - Group Play" or "NBA Paris Game". */
  note?: string;
  broadcasts: string[];
}

/** When a game starts and ends, as the live windows read it (src/features/schedule/live-window.ts). */
export interface GameClock {
  id: GameId;
  /** ISO tip-off time (UTC). */
  date: string;
  state: GameState;
  /** While on and after: the period, 5 and up for overtimes. */
  period?: number;
  /** Postponed or canceled: it won't be played at this time (ESPN lists it as over). */
  calledOff: boolean;
  /** Once final: when its last play (the end of the game) happened, ISO. */
  endedAt?: string;
}

export type SeasonMilestone = "preseasonStart" | "regularSeasonStart" | "playInStart" | "playoffsStart" | "seasonEnd";

/** A league-wide date such as the start of the playoffs. `day` is `YYYY-MM-DD`. */
export interface SeasonDate {
  milestone: SeasonMilestone;
  day: string;
}

/** How a player entered the league, parsed from ESPN's "2009: Rd 1, Pk 7 (GS)". */
export type DraftInfo =
  | {
      kind: "pick";
      year: number;
      round: number;
      pick: number;
      /** ESPN team code at the time, e.g. "GS". */
      team: string;
    }
  | { kind: "undrafted" }
  /** A draft line in a format we don't recognize, shown as ESPN wrote it. */
  | { kind: "other"; text: string };

export interface HeadCoach {
  id: string;
  name: string;
  /** Completed seasons as an NBA head coach, before this one. ESPN leaves it out for some interim coaches. */
  experience?: number;
  headshot?: string;
}

/** Counting stats of one box score line (a player's or a team's game). */
export interface BoxLine {
  pts: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  ftm: number;
  fta: number;
  oreb: number;
  dreb: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  pf: number;
}

/** A line over part of a game, with the minutes it covers (player-minutes, five a minute, for a team). */
export interface PartLine extends BoxLine {
  min: number;
}

/** A player's time on the floor outside garbage time: the minutes, and their team's and the opponent's lines. */
export interface OnFloor {
  min: number;
  team: BoxLine;
  opp: BoxLine;
}

export interface BoxPlayer extends BoxLine {
  id: string;
  name: string;
  starter: boolean;
  /** Minutes played. */
  min: number;
  /** Plus-minus. */
  pm: number;
  /**
   * From the play-by-play, when it was read (see `garbage` on the team): the player's line in garbage time,
   * if they played in it, and their time on the floor outside it.
   */
  garbage?: PartLine;
  on?: OnFloor;
}

export interface BoxTeam extends BoxLine {
  id: string;
  abbreviation: string;
  home: boolean;
  /** Minutes played by the team's players together: 240, plus 25 per overtime. */
  min: number;
  /** Everyone who played. */
  players: BoxPlayer[];
  /**
   * Points in the paint, on fast breaks and off the opponent's turnovers. ESPN has them for teams only, and
   * box scores saved before they were added lack them.
   */
  paintPts?: number;
  fastBreakPts?: number;
  ptsOffTov?: number;
  /**
   * The team's line in garbage time (all zeros when there was none), from the play-by-play. Missing when the
   * play-by-play wasn't read: box scores saved before it was, or a game whose plays didn't add up.
   */
  garbage?: PartLine;
}

/** A finished game's box score. `seasonType` is ESPN's: 2 regular season, 3 playoffs. */
export interface BoxScore {
  gameId: GameId;
  /** ISO tip-off (UTC). */
  date: string;
  /** Season end year (2027 for 2026-27). */
  season: number;
  seasonType: 2 | 3;
  teams: [BoxTeam, BoxTeam];
  /** Outside garbage time, every set of ten on the floor, from the play-by-play (when it was read). */
  stints?: Stint[];
}

/**
 * A stretch of a game with the same ten on the floor: each of the box score's teams' five, the points each
 * scored, and the possessions (each team had about as many).
 */
export interface Stint {
  players: [string[], string[]];
  pts: [number, number];
  poss: number;
}

/** A league transaction as ESPN notes it, e.g. "Signed G Blake Wesley to a 10-day contract." */
export interface Transaction {
  /** `YYYY-MM-DD`, the day it was announced. */
  date: string;
  teamId?: TeamId;
  note: string;
}

/** An item of ESPN's NBA news feed: a story, a game recap or preview, a video. */
export interface NewsArticle {
  /** ESPN's content id. */
  id: string;
  /** ESPN's type: "HeadlineNews", "Story", "Recap", "Preview", "Media". */
  type: string;
  headline: string;
  description?: string;
  /** ISO. */
  published: string;
  /** ESPN+ only: its text is never read. */
  premium: boolean;
  byline?: string;
  url?: string;
  /** NBA athletes and teams ESPN tagged it with (ESPN ids). */
  athletes: string[];
  teams: string[];
  /** The game it recaps or previews. */
  gameId?: string;
  /** ESPN's topic tags, e.g. "nba free agency". */
  topics: string[];
}

/** The text of a free ESPN story. */
export interface ArticleText {
  id: string;
  byline?: string;
  premium: boolean;
  /** Plain text, paragraphs joined by blank lines. */
  text: string;
}

/** One player on ESPN's league-wide injury list. */
export interface InjuryReport {
  playerId: PlayerId;
  teamId: TeamId;
  name: string;
  /** ESPN's status: "Out", "Day-To-Day", "Questionable", "Doubtful", "Probable", "Out For Season", "Suspension". */
  status: string;
  /** Body part ("Knee"), detail ("Sprain"), side ("Left"). */
  injury?: string;
  detail?: string;
  side?: string;
  /** `YYYY-MM-DD`, ESPN's estimate. */
  returnDate?: string;
  /** ESPN's short note, which names who reported it. */
  comment?: string;
  /** ISO, when ESPN last updated the entry. */
  date?: string;
}

/** One play of a game being played (or just over), as the post-game interview tools read it. */
export interface LivePlay {
  period: number;
  /** Time left in the period as ESPN shows it: "11:43", or "45.2" in the last minute. */
  clock: string;
  homeScore: number;
  awayScore: number;
  /** The team the play is credited to. */
  teamId?: TeamId;
  /** ESPN's type: "Jump Shot", "Substitution", "End Period"… */
  type: string;
  text: string;
  scoring: boolean;
  points: number;
  /** The players in it, the one who made it first (the shooter, then an assister or a blocker). */
  playerIds: PlayerId[];
}

/** A player's line in a game being played. */
export interface LivePlayerLine extends BoxLine {
  id: PlayerId;
  name: string;
  jersey?: string;
  position?: string;
  headshot?: string;
  starter: boolean;
  min: number;
  pm: number;
}

export interface LiveSide {
  teamId: TeamId;
  abbreviation: string;
  name: string;
  home: boolean;
  score: number;
  /** Set once the game is over. */
  winner?: boolean;
  /** Points in each period so far. */
  periods: number[];
  /** Those who have played, in ESPN's order (starters first). */
  players: LivePlayerLine[];
}

/** A game as it stands right now: status, score, every player's line and the play-by-play so far. */
export interface LiveGame {
  id: GameId;
  state: GameState;
  /** ESPN's words for the status: "1:31 - 4th Quarter", "End of 3rd Quarter", "Final/OT". */
  statusDetail: string;
  /** While on and after: the period, 5 and up for overtimes. */
  period?: number;
  /** Time left in the period: "5:21", "0.0" between periods. */
  clock?: string;
  /** Between periods (the clock has run out and the next hasn't started). */
  betweenPeriods: boolean;
  /** Once over: when it ended, from ESPN's "End Game" play (ISO). */
  endedAt?: string;
  home: LiveSide;
  away: LiveSide;
  plays: LivePlay[];
}

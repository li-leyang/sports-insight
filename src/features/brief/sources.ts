/**
 * Where the Today brief reads from, and how much each source counts. Edit this list to add, drop or reweigh a
 * source; ids are stored with every item, so keep them stable.
 *
 * Weight (1-5) is how much a source's word counts: it picks a story's headline (the heaviest source's) and adds
 * to its rank. ESPN's own feeds are the record (a trade is official once ESPN's transactions list it). Insiders'
 * scoops from X arrive through outlets that credit them with links (Hoops Rumors, RealGM, ESPN), since X's API is
 * paid. The Athletic is paywalled: only its title and dek are read, never the article.
 */

export type NewsSourceId =
  "espn" | "espn-injuries" | "espn-transactions" | "athletic" | "hoopsrumors" | "realgm" | "cbs" | "yahoo";

export interface NewsSource {
  id: NewsSourceId;
  /** The outlet, as shown on its chip. */
  name: string;
  zh: string;
  /** The feed, for RSS sources; ESPN's JSON is read by src/lib/espn. */
  feed?: string;
  weight: 1 | 2 | 3 | 4 | 5;
  /** Only the title and dek are public. */
  paywalled?: boolean;
  /** The feed mixes in other sports or celebrity news: keep only items that name an NBA team or player. */
  nbaOnly?: boolean;
}

const NEWS_SOURCES: Record<NewsSourceId, NewsSource> = {
  espn: { id: "espn", name: "ESPN", zh: "ESPN", weight: 5 },
  "espn-injuries": { id: "espn-injuries", name: "ESPN injuries", zh: "ESPN 伤病报告", weight: 5 },
  "espn-transactions": { id: "espn-transactions", name: "ESPN transactions", zh: "ESPN 官方交易记录", weight: 5 },
  athletic: {
    id: "athletic",
    name: "The Athletic",
    zh: "The Athletic",
    feed: "https://www.nytimes.com/athletic/rss/nba/",
    weight: 5,
    paywalled: true,
  },
  hoopsrumors: {
    id: "hoopsrumors",
    name: "Hoops Rumors",
    zh: "Hoops Rumors",
    feed: "https://www.hoopsrumors.com/feed",
    weight: 4,
  },
  realgm: {
    id: "realgm",
    name: "RealGM",
    zh: "RealGM",
    feed: "https://basketball.realgm.com/rss/wiretap/0/0.xml",
    weight: 3,
    nbaOnly: true,
  },
  cbs: {
    id: "cbs",
    name: "CBS Sports",
    zh: "CBS Sports",
    feed: "https://www.cbssports.com/rss/headlines/nba/",
    weight: 3,
  },
  yahoo: {
    id: "yahoo",
    name: "Yahoo Sports",
    zh: "雅虎体育",
    feed: "https://sports.yahoo.com/nba/rss/",
    weight: 1,
    nbaOnly: true,
  },
};

export const RSS_SOURCES = Object.values(NEWS_SOURCES).filter((s): s is NewsSource & { feed: string } =>
  Boolean(s.feed),
);

export const sourceOf = (id: string): NewsSource | undefined => NEWS_SOURCES[id as NewsSourceId];

/**
 * Podcasts and YouTube channels for "Worth a listen": new episodes are listed with links. Podcasts with `takes`
 * also get a digest of what was said (the Commentators section, src/features/brief/takes): an hourly GitHub
 * Actions job has Gemini listen to each new episode (scripts/digest-takes.mts). Each digest costs one free-tier
 * request of about 1,900 tokens per minute of audio, so turn it on for shows that fit (README, Commentators).
 * YouTube is listed only, never digested: its terms don't allow reading the audio.
 */
export interface MediaSource {
  id: string;
  kind: "podcast" | "video";
  name: string;
  /** Hosts, as the brief credits them (in English: the show's own names). */
  hosts: string[];
  feed: string;
  /** The show's page (Apple Podcasts, YouTube), for the show's name. */
  home: string;
  weight: 1 | 2 | 3 | 4 | 5;
  /** The show isn't only about the NBA: keep episodes that name an NBA team or player. */
  nbaOnly?: boolean;
  /** Digest each new episode's takes (podcasts only). */
  takes?: boolean;
  /** Other names the hosts go by on air, for the digest's speakers ("Windy" is Brian Windhorst). */
  aliases?: Record<string, string>;
}

const youtube = (channelId: string) => `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;

export const MEDIA_SOURCES: MediaSource[] = [
  {
    id: "zach-lowe",
    kind: "podcast",
    name: "The Zach Lowe Show",
    hosts: ["Zach Lowe"],
    feed: "https://feeds.megaphone.fm/zach-lowe",
    home: "https://podcasts.apple.com/us/podcast/the-zach-lowe-show/id1805478723",
    weight: 5,
    takes: true,
  },
  {
    id: "duncd-on",
    kind: "podcast",
    name: "Dunc'd On",
    hosts: ["Nate Duncan", "Danny Leroux"],
    feed: "https://feeds.simplecast.com/JGGpY1xu",
    home: "https://podcasts.apple.com/us/podcast/duncd-on-basketball-nba-podcast/id986901174",
    weight: 5,
    takes: true,
  },
  {
    id: "hollinger-duncan",
    kind: "podcast",
    name: "Hollinger & Duncan",
    hosts: ["John Hollinger", "Nate Duncan"],
    feed: "https://feeds.simplecast.com/58vfNLpd",
    home: "https://podcasts.apple.com/us/podcast/hollinger-duncan-nba-show-nba-basketball-podcast/id1483267868",
    weight: 4,
    takes: true,
  },
  {
    id: "thinking-basketball",
    kind: "podcast",
    name: "Thinking Basketball",
    hosts: ["Ben Taylor"],
    feed: "https://rss.art19.com/thinking-basketball",
    home: "https://podcasts.apple.com/us/podcast/thinking-basketball/id1428290303",
    weight: 4,
    takes: true,
  },
  {
    id: "the-mismatch",
    kind: "podcast",
    name: "The Mismatch",
    hosts: ["Chris Vernon", "David Jacoby"],
    feed: "https://feeds.megaphone.fm/the-jj-redick-podcast",
    home: "https://podcasts.apple.com/us/podcast/the-mismatch/id1317853625",
    weight: 4,
    takes: true,
  },
  {
    id: "hoop-collective",
    kind: "podcast",
    name: "The Hoop Collective",
    hosts: ["Brian Windhorst"],
    feed: "https://feeds.megaphone.fm/ESP4033296397",
    home: "https://podcasts.apple.com/us/podcast/brian-windhorst-the-hoop-collective/id293376147",
    weight: 4,
    takes: true,
    aliases: { Windy: "Brian Windhorst" },
  },
  {
    id: "first-take",
    kind: "podcast",
    name: "First Take",
    hosts: ["Stephen A. Smith"],
    feed: "https://feeds.megaphone.fm/ESP1539938155",
    home: "https://podcasts.apple.com/us/podcast/first-take/id428989929",
    weight: 3,
    // Daily, mostly football in the fall: only episodes that name an NBA team or player, and only their NBA takes.
    nbaOnly: true,
    takes: true,
    aliases: { "Stephen A.": "Stephen A. Smith", "Stephen A": "Stephen A. Smith" },
  },
  {
    id: "straight-shooter",
    kind: "podcast",
    name: "The Stephen A. Smith Show",
    hosts: ["Stephen A. Smith"],
    feed: "https://feeds.simplecast.com/e9PEEGqn",
    home: "https://podcasts.apple.com/us/podcast/the-stephen-a-smith-show/id1645921498",
    weight: 2,
    // Formerly "Straight Shooter with Stephen A."; weekly, mostly politics now.
    nbaOnly: true,
    takes: true,
    aliases: { "Stephen A.": "Stephen A. Smith", "Stephen A": "Stephen A. Smith" },
  },
  {
    id: "ringer-nba",
    kind: "podcast",
    name: "The Ringer NBA Show",
    hosts: [],
    feed: "https://feeds.megaphone.fm/the-ringer-nba-show",
    home: "https://podcasts.apple.com/us/podcast/the-ringer-nba-show/id1109271715",
    weight: 3,
  },
  {
    id: "kevin-oconnor",
    kind: "podcast",
    name: "The Kevin O'Connor Show",
    hosts: ["Kevin O'Connor"],
    feed: "https://feeds.simplecast.com/IFzdBR43",
    home: "https://podcasts.apple.com/us/podcast/the-kevin-oconnor-show/id1769225582",
    weight: 3,
    takes: true,
  },
  {
    id: "mind-the-game",
    kind: "podcast",
    name: "Mind the Game",
    hosts: ["JJ Redick"],
    feed: "https://rss.art19.com/mind-the-game",
    home: "https://podcasts.apple.com/us/podcast/mind-the-game/id1736431000",
    weight: 3,
    takes: true,
  },
  {
    id: "bill-simmons",
    kind: "podcast",
    name: "The Bill Simmons Podcast",
    hosts: ["Bill Simmons"],
    feed: "https://feeds.megaphone.fm/the-bill-simmons-podcast",
    home: "https://podcasts.apple.com/us/podcast/the-bill-simmons-podcast/id1043699613",
    weight: 3,
    nbaOnly: true,
  },
  {
    id: "open-floor",
    kind: "podcast",
    name: "Open Floor",
    hosts: [],
    feed: "https://feeds.redcircle.com/bf971aa9-4402-455c-8c9e-63c4a210757a",
    home: "https://podcasts.apple.com/us/podcast/open-floor-sis-nba-show/id1050847009",
    weight: 2,
  },
  {
    id: "realgm-radio",
    kind: "podcast",
    name: "RealGM Radio",
    hosts: [],
    feed: "https://feeds.simplecast.com/ucftpK4Y",
    home: "https://podcasts.apple.com/us/podcast/realgm-radio/id325045115",
    weight: 2,
  },
  {
    id: "yt-zach-lowe",
    kind: "video",
    name: "The Zach Lowe Show",
    hosts: ["Zach Lowe"],
    feed: youtube("UCS5fdgvuA-fCPZQsk0unKnw"),
    home: "https://www.youtube.com/@TheZachLoweShow",
    weight: 4,
  },
  {
    id: "yt-thinking-basketball",
    kind: "video",
    name: "Thinking Basketball",
    hosts: ["Ben Taylor"],
    feed: youtube("UC3HPbvB6f58X_7SMIp6OPYw"),
    home: "https://www.youtube.com/@ThinkingBasketball",
    weight: 4,
  },
  {
    id: "yt-stephen-a",
    kind: "video",
    name: "Stephen A. Smith",
    hosts: ["Stephen A. Smith"],
    feed: youtube("UC2OREBiIbDChxvmDeg30Bsg"),
    home: "https://www.youtube.com/@MrStephenASmith",
    weight: 2,
    nbaOnly: true,
  },
  {
    id: "yt-nba-on-espn",
    kind: "video",
    name: "NBA on ESPN",
    hosts: [],
    feed: youtube("UCVSSpcmZD2PwPBqb8yKQKBA"),
    home: "https://www.youtube.com/@NBAonESPN",
    weight: 2,
  },
];

export const mediaSourceOf = (id: string) => MEDIA_SOURCES.find((s) => s.id === id);

/** The podcasts whose episodes get a digest of takes. */
export const TAKES_SOURCES = MEDIA_SOURCES.filter((s) => s.takes && s.kind === "podcast");

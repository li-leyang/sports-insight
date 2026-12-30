/**
 * Items into stories: the same news from several outlets becomes one story, with one headline and every outlet
 * beside it. Deterministic, no model. Pure, unit tested in tests/unit/brief-cluster.test.ts.
 *
 * 1. Anchors: an ESPN transaction, an ESPN injury change and a game are each a story; items about the same
 *    player (or game) and the same kind of thing within 48 hours of its first item join it.
 * 2. Otherwise an item joins a story about the same main player (or the same two teams) and the same kind of thing
 *    within 36 hours of its first item whose titles are alike enough.
 *    The windows count from the first item, not the last: counted from the last, a big story (a trade and two
 *    days of reactions to it) kept taking in every new item about its players and never ended, so one headline
 *    led the brief for days.
 * 3. A roster move stays a report until an ESPN transaction joins its story, or an outlet says the team announced it.
 * 4. The headline is the heaviest source's title: for a roster move the first report's, for anything else among the
 *    story's latest items (a game's recap over its preview), so an injury or a game shows where it is now, not
 *    where it began. The first credited item says who broke it, and keeps saying so as later outlets confirm it
 *    (insiders.ts, firstCredit).
 */
import { announcedOfficially, firstCredit } from "./insiders";
import { MOVES, type NewsItem, type Story, type Topic } from "./model";

const HOUR = 3_600_000;
const ANCHOR_WINDOW = 48 * HOUR;
const WINDOW = 36 * HOUR;
/** The headline is picked among the items this close to the story's latest. */
const HEADLINE_WINDOW = 12 * HOUR;

/** Words too common in NBA headlines to say two are about the same thing. */
const STOP = new Set(
  (
    "a an the and or of to in on at for with from by as is are was be been has have had it its his her their after " +
    "before over into vs nba team teams player players game games season source sources report reports says said " +
    "could would will may might new latest update news per amid about against this that what who why how one two " +
    "three first last night monday tuesday wednesday thursday friday saturday sunday week weeks year years"
  ).split(" "),
);

/** Content words, lowercase and singular-ish: "Nuggets release DeRozan" -> nugget, release, derozan. */
export function titleWords(title: string): Set<string> {
  return new Set(
    title
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/'s\b/g, "")
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 1 && !STOP.has(w))
      .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w)),
  );
}

/** Jaccard similarity of two titles' content words, 0 to 1. */
export function similarity(a: string, b: string): number {
  const [x, y] = [titleWords(a), titleWords(b)];
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / (x.size + y.size - shared);
}

/** Topics close enough to be one story: a reported trade and a waiver of a player in it are not. */
const family = (t: Topic) => (MOVES.includes(t) ? `move:${t === "extension" ? "signing" : t}` : t);

/** For the same weight, what reads best as a headline: what happened, then its highlights, then the preview. */
const HEADLINE_KIND: Record<NewsItem["kind"], number> = {
  news: 0,
  recap: 0,
  transaction: 0,
  injury: 0,
  video: 1,
  preview: 2,
};

const isAnchor = (item: NewsItem) => item.kind === "transaction" || item.kind === "injury";

interface Draft {
  items: NewsItem[];
  topic: Topic;
  players: string[];
  /**
   * Whom it is mainly about: each item's first player, and every player an ESPN anchor names. An injury change
   * joins only a story mainly about its player, not one that mentions him in passing.
   */
  mains: Set<string>;
  teams: string[];
  gameId?: string;
  firstAt: number;
  lastAt: number;
  anchored: boolean;
}

/** Whom an item is mainly about: an anchor's every player, else its first. */
const mainsOf = (item: NewsItem) => (isAnchor(item) ? item.players : item.players.slice(0, 1));

const time = (item: NewsItem) => new Date(item.publishedAt).getTime();
const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];
const sameTwoTeams = (a: string[], b: string[]) =>
  a.length >= 2 && b.length >= 2 && a.slice(0, 2).every((t) => b.includes(t));

/** How well an item fits a story: undefined when it doesn't, else higher is better. */
function fit(item: NewsItem, story: Draft): number | undefined {
  const at = time(item);
  const anchored = story.anchored || isAnchor(item);
  const window = anchored ? ANCHOR_WINDOW : WINDOW;
  // From the story's first item: a story can't run on forever by taking in one more item at a time.
  if (at - story.firstAt > window || story.lastAt - at > window) return undefined;
  // A game: its recaps and previews, by ESPN's event id, or a recap naming both teams.
  if (story.gameId && item.gameId) return story.gameId === item.gameId ? 2 : undefined;
  if (story.topic === "game" || item.topic === "game") {
    if (story.topic !== item.topic) return undefined;
    return sameTwoTeams(item.teams, story.teams) && similarity(item.title, titleOf(story)) >= 0.1 ? 1 : undefined;
  }
  if (family(item.topic) !== family(story.topic)) return undefined;
  // Two ESPN anchors are two stories: two transactions, or two injury changes.
  if (isAnchor(item) && story.anchored) return undefined;
  const lead = item.players[0];
  const samePlayer =
    lead !== undefined && (isAnchor(item) || story.anchored ? story.mains.has(lead) : story.players.includes(lead));
  const sim = Math.max(...story.items.map((i) => similarity(i.title, item.title)));
  // An anchor names its players exactly, so the same player and kind of move is the same story.
  if (samePlayer && anchored) return 1 + sim;
  if (samePlayer && sim >= 0.12) return 1 + sim;
  if (!lead && !story.players.length && sameTwoTeams(item.teams, story.teams) && sim >= 0.3) return sim;
  return sim >= 0.5 && (samePlayer || !lead || !story.players.length) ? sim : undefined;
}

const titleOf = (story: Draft) => story.items[0].title;

/**
 * Stories from items, in no particular order. `weight` is a source's weight (sources.ts); `rank` scores a story
 * (rank.ts), so the stored stories carry their rank.
 */
export function clusterItems(
  items: NewsItem[],
  weight: (source: string) => number,
  rank: (story: Omit<Story, "score">, items: NewsItem[]) => Pick<Story, "score" | "heat">,
): Story[] {
  const drafts: Draft[] = [];
  for (const item of [...items].sort((a, b) => time(a) - time(b) || a.id.localeCompare(b.id))) {
    let best: { story: Draft; score: number } | undefined;
    for (const story of drafts) {
      const score = fit(item, story);
      if (score !== undefined && (!best || score > best.score)) best = { story, score };
    }
    if (best) {
      const s = best.story;
      s.items.push(item);
      s.players = union(s.players, item.players);
      for (const p of mainsOf(item)) s.mains.add(p);
      s.teams = union(s.teams, item.teams);
      s.gameId ??= item.gameId;
      s.firstAt = Math.min(s.firstAt, time(item));
      s.lastAt = Math.max(s.lastAt, time(item));
      // An ESPN anchor says what it is: a reported trade that ESPN lists as a trade.
      if (isAnchor(item)) s.topic = item.topic;
      s.anchored ||= isAnchor(item);
    } else
      drafts.push({
        items: [item],
        topic: item.topic,
        players: item.players,
        mains: new Set(mainsOf(item)),
        teams: item.teams,
        gameId: item.gameId,
        firstAt: time(item),
        lastAt: time(item),
        anchored: isAnchor(item),
      });
  }
  return drafts.map((d) => {
    const first = d.items[0];
    // The heaviest source's item, its earliest; for the same weight, an article over ESPN's bare notes, and a recap
    // over the highlights over the preview. A roster move's from all its items (the move is the news, and the first report says it best);
    // anything else's from its latest, so it says where the story is now.
    const move = MOVES.includes(d.topic);
    const headline = d.items
      .filter((i) => move || d.lastAt - time(i) <= HEADLINE_WINDOW)
      .sort(
        (a, b) =>
          weight(b.source) - weight(a.source) ||
          Number(isAnchor(a)) - Number(isAnchor(b)) ||
          HEADLINE_KIND[a.kind] - HEADLINE_KIND[b.kind] ||
          time(a) - time(b),
      )[0];
    const story: Omit<Story, "score"> = {
      id: first.id,
      topic: d.topic,
      status:
        MOVES.includes(d.topic) &&
        !d.items.some((i) => i.kind === "transaction" || announcedOfficially(i.title, i.summary))
          ? "report"
          : "official",
      headlineId: headline.id,
      players: d.players,
      teams: d.teams,
      gameId: d.gameId,
      firstAt: new Date(d.firstAt).toISOString(),
      lastAt: new Date(d.lastAt).toISOString(),
      // The earliest credit; the page falls back to the first item's outlet.
      firstReporter: firstCredit(d.items.map((i) => i.reporter)),
      outlets: new Set(d.items.map((i) => i.source)).size,
      heat: {},
      items: d.items.map((i) => i.id),
    };
    return { ...story, ...rank(story, d.items) };
  });
}

/**
 * Who broke a story, and how much that counts. Pure, unit tested in tests/unit/brief-insiders.test.ts.
 *
 * Shams Charania (ESPN) breaks most of the league's trades and signings first, and is right: a move he reports
 * is an insider report, not a rumor. It leads the brief and is pushed as breaking news (rank.ts, push/select.ts).
 * A few others break news reliably enough to be pushed too, a step below him (`tier: "top"`). Everyone else
 * here is credited by name. Edit the list to add, drop or reweigh an insider; the X handle is how an outlet's
 * link to his post credits him.
 */
import { MOVES, type Story, type Topic } from "./model";

/** lead: Shams. top: the other insiders a push credits. reporter: anyone else named. outlet: "sources told ESPN". */
export type CreditTier = "lead" | "top" | "reporter" | "outlet";

interface Insider {
  name: string;
  /** X handle, lowercase. */
  handle: string;
  tier: "lead" | "top" | "reporter";
  /** Shorter names outlets credit him by, next to a reporting word ("Charania reports", "per Shams"). */
  aliases?: string[];
  /** The outlet he reports for: a "sources told ESPN" credit is his when a later item names him. */
  outlet?: string;
  /** What a label calls him, when the league knows him by less than his full name ("Shams"). */
  short?: string;
}

const INSIDERS: Insider[] = [
  {
    name: "Shams Charania",
    handle: "shamscharania",
    tier: "lead",
    aliases: ["Charania", "Shams"],
    outlet: "ESPN",
    short: "Shams",
  },
  // The Stein Line, Bleacher Report and the LA Times: each first on many moves of the last few seasons.
  { name: "Marc Stein", handle: "thesteinline", tier: "top", aliases: ["Stein"], outlet: "The Stein Line" },
  { name: "Jake Fischer", handle: "jakelfischer", tier: "top", aliases: ["Fischer"] },
  { name: "Chris Haynes", handle: "chrisbhaynes", tier: "top", aliases: ["Haynes"] },
  // ESPN's senior insider: less often first than Shams, but a move he reports is as good as done.
  { name: "Brian Windhorst", handle: "windhorstespn", tier: "top", aliases: ["Windhorst"], outlet: "ESPN" },
  { name: "Michael Scotto", handle: "mikeascotto", tier: "reporter" },
  { name: "Bobby Marks", handle: "bobbymarks42", tier: "reporter" },
  { name: "Tim MacMahon", handle: "espn_macmahon", tier: "reporter", outlet: "ESPN" },
  { name: "Tim Bontemps", handle: "timbontemps", tier: "reporter", outlet: "ESPN" },
  { name: "Anthony Slater", handle: "anthonyvslater", tier: "reporter" },
  { name: "Kelly Iko", handle: "kellyiko", tier: "reporter" },
  { name: "Law Murray", handle: "lawmurraythenu", tier: "reporter" },
  { name: "Evan Sidery", handle: "esidery", tier: "reporter" },
  { name: "Keith Smith", handle: "keithsmithnba", tier: "reporter" },
  { name: "Chris Mannix", handle: "chrismannixys", tier: "reporter" },
  { name: "Kevin O'Connor", handle: "kevinoconnornba", tier: "reporter" },
  { name: "Sam Amick", handle: "sam_amick", tier: "reporter" },
  { name: "John Hollinger", handle: "johnhollinger", tier: "reporter" },
  { name: "Frank Isola", handle: "frankisola", tier: "reporter" },
  { name: "Ian Begley", handle: "ianbegley", tier: "reporter" },
  { name: "Fred Katz", handle: "fredkatz", tier: "reporter" },
  { name: "Ramona Shelburne", handle: "mcten", tier: "reporter", outlet: "ESPN" },
  { name: "Dave McMenamin", handle: "davemcmenamin", tier: "reporter", outlet: "ESPN" },
  { name: "Ohm Youngmisuk", handle: "ohmmyoungmisuk", tier: "reporter", outlet: "ESPN" },
];

const BY_NAME = new Map(INSIDERS.map((i) => [i.name, i]));
const BY_HANDLE = new Map(INSIDERS.map((i) => [i.handle, i]));

/** The insiders whose scoops are pushed as breaking news ("Shams Charania reports"). */
export const PUSHED_INSIDERS: ReadonlySet<string> = new Set(
  INSIDERS.filter((i) => i.tier !== "reporter").map((i) => i.name),
);

/** Outlets a story may credit without naming anyone ("sources told ESPN"). */
const OUTLETS = [
  "ESPN",
  "The Athletic",
  "Yahoo Sports",
  "The Stein Line",
  "NBA Insider",
  "HoopsHype",
  "Bleacher Report",
  "The Ringer",
  "NBA.com",
  "Sportico",
];

/** What a label calls a credited name: "Shams" for Shams Charania, else the name. */
export const shortName = (name: string) => BY_NAME.get(name)?.short ?? name;

/** How much a credit counts; undefined for no credit. Names the list doesn't know are reporters. */
export function creditTier(name: string | undefined): CreditTier | undefined {
  if (!name) return undefined;
  const insider = BY_NAME.get(name);
  if (insider) return insider.tier;
  return OUTLETS.includes(name) ? "outlet" : "reporter";
}

const CUE = String.raw`(?:reports?|reported|reporting|told|tells?|according to|per|via|tweets?|tweeted|writes|wrote|hears|confirms?|confirmed|adds|first reported|as reported by|(?:was )?(?:the )?first to report|(?:news|word) came (?:down )?from)`;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Each name an insider goes by, with the pattern of it next to a reporting word. */
const PATTERNS = INSIDERS.flatMap((insider) => [
  // An embedded post, as text: "... sources tell ESPN. pic.twitter.com/... \u2014 Shams Charania (@ShamsCharania)",
  // signed with a long dash, an en dash or a hyphen.
  { insider, re: new RegExp(String.raw`[\u2014\u2013-]\s*${escape(insider.name)}\s*\(@${insider.handle}\)`, "i") },
  ...[insider.name, ...(insider.aliases ?? [])].map((alias) => {
    const name = String.raw`\b${escape(alias)}\b`;
    return {
      insider,
      // "sources told ESPN's Shams Charania", "per Charania", "reports Shams Charania of ESPN (Twitter link)",
      // "Marc Stein reports", "Charania (ESPN) adds", "Jake Fischer of Bleacher Report and The Stein Line reports".
      re: new RegExp(
        String.raw`${CUE}\s+(?:\S+\s+){0,3}?${name}(?!['’]s)|${name}\s*(?:\([^)]*\)\s*)?(?:of \S+(?: \S+){0,4}? )?${CUE}\b`,
        "i",
      ),
    };
  }),
]);

/** Hoops Rumors' updates, newest first, each "December 29, 3:08 pm:" (or "3:08 pm:") starting one. */
function updates(text: string): string[] {
  const parts = text.split(/(?=\b(?:[A-Z][a-z]+ \d{1,2}, )?\d{1,2}:\d{2} ?[ap]m:)/);
  return parts.length > 1 ? parts : [text];
}

/**
 * Who broke an item: the first insider it names next to a reporting word ("league sources told ESPN's Shams
 * Charania", "Charania reports"), else the first insider's X post it links or embeds, else the outlet it says
 * sources told ("sources told ESPN"). Undefined when it credits no one we know.
 */
export function creditOf(text: string, html = ""): string | undefined {
  const plain = text.replace(/\s+/g, " ");
  // An item updated as news came in ("December 29, 3:08 pm: ... 11:33 am: ...") broke in its last, oldest part.
  for (const part of updates(plain).reverse()) {
    let best: { name: string; at: number } | undefined;
    for (const { insider, re } of PATTERNS) {
      const m = re.exec(part);
      if (m && (!best || m.index < best.at)) best = { name: insider.name, at: m.index };
    }
    if (best) return best.name;
  }
  for (const m of html.matchAll(/https?:\/\/(?:www\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]+)\/status\//g)) {
    const insider = BY_HANDLE.get(m[1].toLowerCase());
    if (insider) return insider.name;
  }
  const outlet = new RegExp(String.raw`sources? (?:told|tell|tells|informed) (${OUTLETS.join("|")})\b`, "i").exec(
    plain,
  );
  return outlet ? OUTLETS.find((o) => o.toLowerCase() === outlet[1].toLowerCase()) : undefined;
}

/**
 * Whether an item of this topic is news someone breaks: a move, an injury or a suspension. Previews, recaps,
 * columns, grades, trade ideas, landing spots and fantasy notes ("game" and "other") cite the insider who broke
 * the news and embed his posts for what is already known, but the reporting isn't theirs: a Nets preview with
 * Shams's post on Lillard embedded, or a fan's "the Celtics should sign Draymond, per Shams", is not his report.
 */
export const isNews = (topic: Topic) => MOVES.includes(topic) || topic === "injury" || topic === "suspension";

/**
 * Who broke an item, as `creditOf` reads it, when the item is news (`isNews`); undefined for commentary, which
 * credits no one, so it can't lend a story an insider's label or rank.
 */
export function newsCredit(topic: Topic, text: string, html?: string): string | undefined {
  return isNews(topic) ? creditOf(text, html) : undefined;
}

/**
 * An insider's byline on ESPN news of a move (Shams writes up his own scoops): his credit, when the text names no
 * one. Columns and recaps aren't scoops, so only news (`isNews`).
 */
export function bylineCredit(byline: string | undefined, topic: Story["topic"]): string | undefined {
  if (!byline || !isNews(topic)) return undefined;
  const named = INSIDERS.filter(
    (i) => i.tier !== "reporter" && new RegExp(String.raw`\b${i.name}\b`, "i").test(byline),
  );
  return named[0]?.name;
}

/**
 * The story's first credit, kept as later outlets join: the earliest item's, except that a bare outlet ("sources
 * told ESPN") gives way to its own insider when a later item names him ("sources told ESPN's Shams Charania").
 */
export function firstCredit(credits: (string | undefined)[]): string | undefined {
  const named = credits.filter((c): c is string => Boolean(c));
  const first = named[0];
  if (!first || creditTier(first) !== "outlet") return first;
  return named.find((c) => BY_NAME.get(c)?.outlet === first) ?? first;
}

/** A sentence that says a move is done and announced: "the Warriors officially acquired", "the trade is now official". */
const ANNOUNCED = [
  /\b(officially|formally)\s+(acquired?|acquires|sign(s|ed)?|re-sign(s|ed)?|trade[sd]?|waive[sd]?|release[sd]?|complete[sd]?|announce[sd]?|finalize[sd]?|extend(s|ed)?|confirm(s|ed)?)\b/i,
  /\b(trade|deal|signing|move|swap|extension|contract|buyout)\s+(is|are|has been|have been|was|became)\s+(now\s+)?official\b/i,
  /\bmade (it|the (trade|deal|signing|move|swap|extension)) official\b/i,
  /\b(announced|confirmed) (on \w+ )?(that )?(they|it|the team) ha(ve|s|d) (acquired|signed|traded|waived|released|agreed)\b/i,
];
/** A headline that is the team's announcement: "Spurs announce Fox extension", "Trade official". */
const ANNOUNCED_TITLE = /\b(announce[sd]?|officially|official)\b/i;
/** "...cannot be made official until July", "expected to be announced", a question: not done yet. */
const NOT_YET = /\b(not|n't|yet to|until|once|expected|will|would|could|can|pending|before|if|when|whether)\b|\?/i;

/**
 * Whether a team's own statement made the move official, as an outlet says (ESPN's transactions list often lags
 * a day): the title, or one of the summary's first sentences. Undecided cases stay reports.
 */
export function announcedOfficially(title: string, summary = ""): boolean {
  if (!NOT_YET.test(title) && (ANNOUNCED_TITLE.test(title) || ANNOUNCED.some((re) => re.test(title)))) return true;
  return summary
    .split(/(?<=[.!?])\s+/)
    .slice(0, 3)
    .some((s) => !NOT_YET.test(s) && ANNOUNCED.some((re) => re.test(s)));
}

/**
 * How a roster move is labeled: official once ESPN lists it (or the team announced it), Shams's report as his,
 * another named credit as "per X", a report nobody is credited with as a rumor. Undefined for other stories.
 */
export type MoveLabel =
  { kind: "official" } | { kind: "insider"; by: string } | { kind: "reported"; by: string } | { kind: "rumor" };

export function moveLabel(story: Pick<Story, "topic" | "status" | "firstReporter">): MoveLabel | undefined {
  if (!MOVES.includes(story.topic)) return undefined;
  if (story.status === "official") return { kind: "official" };
  const by = story.firstReporter;
  if (!by) return { kind: "rumor" };
  return creditTier(by) === "lead" ? { kind: "insider", by } : { kind: "reported", by };
}

/**
 * What an item is about (a trade, an injury, a game) and who broke it. Pure, unit tested in
 * tests/unit/brief-classify.test.ts.
 */
import type { Topic } from "./model";

/** Opinion and analysis about moves ("trade guide", "landing spots"): not news of a move. */
const ANALYSIS =
  /\b(guide|proposals?|ideas|best fits?|landing spots?|grades?|winners and losers|mock|ranking|rankings|power rankings|predictions?|fantasy|bets?|odds|picks? to make|risers and fallers|takeaways|what we learned|questions)\b/i;
const INJURY =
  /\b(injur\w*|sprain\w*|strain\w*|fracture\w*|torn|tears?|surgery|mri|day-to-day|questionable|doubtful|probable|ruled out|out for (the )?season|concussion|bruise\w*|soreness|sidelined|upgraded|downgraded|re-evaluated|knee|ankle|hamstring|achilles|illness|miss(es)? \w+( to \w+)? (games|weeks|months)|status for)\b/i;
const TRADE = /\b(trade[sd]?|trading|acquir\w*|swap|deal sends|sent to|ships?|shipped|dealt)\b/i;
const EXTENSION = /\b(extension|extend(s|ed)?)\b/i;
const RELEASE = /\b(waive[sd]?|waiving|release[sd]?|releasing|buyout|part ways|parting ways|cut(s)?)\b/i;
const SIGNING = /\b(sign(s|ed|ing)?|agree(s|d)? to|10-day|two-way|re-sign\w*|converts?|inks?)\b/i;
const SUSPENSION = /\b(suspend\w*|suspension|fined|fines?)\b/i;
const OFFCOURT =
  /\b(arrest\w*|lawsuit|sued|charged|court|police|divorce|charity|business|nike|sneakers?|shoe deal|owner\w*|sale|sold|media rights|commissioner|adam silver|expansion|investigation|gambling|podcast|documentary|apolog\w*)\b/i;
const GAME =
  /\b(\d{2,3}-\d{2,3}|beat|beats|top|tops|rout\w*|hold off|holds off|rally|rallies|win streak|losing streak|snap\w*|edge[sd]?|outlast\w*|stun\w*|scores \d+|lead\w* .+ (past|over))\b/i;

/** Roundups of several stories ("Sixers Notes: Maxey, Embiid", "Stein's Latest: ...", ESPN's "NBA buzz"). */
const ROUNDUP =
  /^(.{0,40}\b(notes|latest|rumors|mailbag|buzz|roundup|observations|takeaways)\b\s*:|nba buzz\b|.*\blive updates\b)/i;
/** Opinion: questions and what someone should do ("Steph Curry needs help, and the Warriors need to make a trade"). */
const OPINION =
  /\?\s*$|\b(should|needs? to|must|why|how the|what (the|all|we|to)|before it's too late|is it time|it's time|case for|case against)\b/i;

/** The topic of an item from its title (and summary, for the weaker cues). ESPN's type marks recaps and previews. */
export function topicOf(title: string, summary = "", espnType?: string): Topic {
  if (espnType === "Recap" || espnType === "Preview") return "game";
  if (ROUNDUP.test(title)) return "other";
  if (ANALYSIS.test(title)) return OFFCOURT.test(title) ? "offcourt" : "other";
  if (SUSPENSION.test(title)) return "suspension";
  // An injury update asked as a question is still news of the injury.
  if (INJURY.test(title)) return "injury";
  if (OPINION.test(title)) return OFFCOURT.test(title) ? "offcourt" : "other";
  if (TRADE.test(title)) return "trade";
  if (EXTENSION.test(title)) return "extension";
  if (RELEASE.test(title)) return "release";
  if (SIGNING.test(title)) return "signing";
  if (OFFCOURT.test(title)) return "offcourt";
  if (GAME.test(title)) return "game";
  // Hoops Rumors' and RealGM's titles are short; the first sentence says more.
  const lead = summary.split(/(?<=\.)\s/)[0] ?? "";
  if (INJURY.test(lead) && !TRADE.test(lead)) return "injury";
  if (TRADE.test(lead)) return "trade";
  return "other";
}

/** An ESPN transaction kind (src/features/transactions/parse.ts) as a topic. */
export function topicOfTransaction(kinds: string[]): Topic {
  if (kinds.includes("trade")) return "trade";
  if (kinds.includes("release")) return "release";
  if (kinds.includes("signing")) return /extension/i.test(kinds.join(" ")) ? "extension" : "signing";
  if (kinds.includes("suspension")) return "suspension";
  if (kinds.includes("injury")) return "injury";
  return "other";
}

/**
 * The hot lists' NBA entries made into a short list of what matters: entries about the same thing (on Hupu, X and
 * the other lists) become one trend, each trend is grounded in the site's own sources when they explain it, and
 * the trends are ranked by how hot they are, who they are about and what kind of thing happened, so a trade or an
 * injury comes before a pundit's take and a meme. The news job makes it every scheduled run and stores it
 * (src/features/brief/trend-job.ts); the Trending page shows the first few. Pure, unit tested in
 * tests/unit/trending-digest.test.ts.
 */
import { PLATFORMS, type PlatformId } from "./platforms";

/** What happened, from an entry's words: the events that make news first, then the rest. */
export type TrendTopic = "trade" | "move" | "injury" | "record" | "game" | "controversy" | "award" | "other";

/**
 * How an entry says it: a report or an official word (`news`), someone's opinion (`commentary`), or a fans'
 * thread with little news in it: a poll, a question, a birthday, a meme (`chatter`).
 */
export type TrendTone = "news" | "commentary" | "chatter" | "plain";

/** A hot-list entry as the digest reads it. */
export interface DigestInput {
  platform: PlatformId;
  /** The platform and title: the Trending page's key for the entry. */
  key: string;
  rank: number;
  title: string;
  url: string;
  heat?: number;
  heatPlus?: boolean;
  /** How many entries the list had: the 22nd of 50 is higher than the 22nd of 25. */
  listSize: number;
  teams: string[];
  players: string[];
  /** Players named only as who is speaking ("麦迪：库里从未有过..."): the entry is not about them. */
  speakers?: string[];
}

/**
 * Something the site's own sources say happened (a news story, with its injury and transaction items, or a game's
 * box score), which an entry may be about. Made by the news job from its stories and box scores.
 */
export interface GroundEvent {
  /** "story:<first item id>" or "game:<ESPN game id>": a story about a game is the game. */
  id: string;
  topic: TrendTopic;
  /** Most important first. */
  players: string[];
  teams: string[];
  /** Last news of it, ms. */
  at: number;
  /** The story's rank in the brief (rank.ts), about 5 to 30; a game's is its best line's. */
  weight: number;
}

interface DigestEntry {
  platform: PlatformId;
  key: string;
  rank: number;
  title: string;
  url: string;
  heat?: number;
  heatPlus?: boolean;
}

export interface TrendCluster {
  /** Its family of events' id (familiesOf), else "t:" and the lead entry's key. */
  id: string;
  /** The event that explains it (its hottest entry's), when the site's sources have one. */
  anchor?: string;
  topic: TrendTopic;
  tone: TrendTone;
  score: number;
  /** Little news in it: never in the first few, and last in the rest. */
  low: boolean;
  /** The entries, the hottest (the lead) first. */
  entries: DigestEntry[];
  /** Who it is about, most named first: the speakers left out. */
  players: string[];
  teams: string[];
}

/** A trend as stored for the page (brief_state "trend-digest"), with what happened when it is known. */
export interface StoredTrend extends TrendCluster {
  /** Among the first the page shows. */
  top: boolean;
  /** One or two sentences in each language, by the model, from the site's own sources. */
  summary?: { zh: string; en: string; model: string; at: string };
  /** The model found nothing in the sources that explains it. */
  unclear?: boolean;
}

export interface StoredDigest {
  /** When the lists behind it were read (ISO). */
  at: string;
  /** The page's order: the first few, then the rest, low-signal last. */
  trends: StoredTrend[];
}

export interface DigestContext {
  /** Wikipedia editions with an article on the player (players/all-time.ts): how famous he is. */
  fame: (playerId: string) => number;
  /** Players Chinese readers follow whatever their fame: Chinese players. */
  local?: (playerId: string) => boolean;
  now: number;
}

/** How many trends the page shows before "show more", and at most how many of them only Hupu has. */
export const TOP_SIZE = 10;
export const HUPU_TOP_CAP = 4;
/** Below this a trend counts as low-signal even when it is not chatter. */
const LOW_SCORE = 30;

const ZH_TOPIC: [TrendTopic, RegExp][] = [
  ["injury", /伤|缺阵|缺席|伤停|伤退|复出|X光|核磁|扭伤|拉伤|骨折|撕裂|手术|休战|轮休|无缘|出战成疑|每日观察|疑似/],
  ["trade", /交易|换来|换取|送走|送出|下家|截止日|追求|报价|兜售|离队|重聚|得到.{0,12}(签|首轮|次轮)|互换东家|谁赚/],
  ["move", /签约|签下|续约|顶薪|买断|裁掉|裁员|召回|下放|双向合同|10天合同|自由球员|加盟|合同/],
  ["record", /纪录|记录|历史第|史上|生涯(新高|最|首次)|最年轻|最快|用时最少|队史|第一人|追平|超越|里程碑|首位|首次/],
  ["controversy", /争议|吹罚|判罚|误判|冲突|驱逐|罚款|禁赛|推搡|互喷|怒喷|炮轰|不满|批评|道歉|恶意犯规|技术犯规|嘘/],
  ["award", /MVP|最佳|全明星|入选|评选|当选|周最佳|月最佳|票王|奖/],
  [
    "game",
    /\d+分|\d+-\d+|击败|大胜|狂胜|力克|险胜|逆转|绝杀|准绝杀|连胜|连败|战胜|不敌|负于|惨败|三双|两双|全场|半场|加时|拿下|砍下|轰下/,
  ],
];

const EN_TOPIC: [TrendTopic, RegExp][] = [
  [
    "injury",
    /\b(injur\w*|sprain\w*|strain\w*|fracture\w*|torn|surgery|mri|ruled out|out for|day-to-day|questionable)\b/i,
  ],
  ["trade", /\b(trade[sd]?|trading|acquir\w*|deal|dealt|swap|traded to)\b/i],
  ["move", /\b(sign(s|ed|ing)?|extension|waive[sd]?|buyout|release[sd]?|recall\w*|two-way|10-day)\b/i],
  ["record", /\b(record|all-time|history|historic|youngest|fastest|first ever|career[- ]high|passes|ties)\b/i],
  ["controversy", /\b(eject\w*|suspend\w*|fined?|fight|scuffle|altercation|flagrant|technical|apolog\w*)\b/i],
  ["award", /\b(mvp|all-star|award|named|player of the (week|month)|rookie of)\b/i],
  [
    "game",
    /\b(\d{2,3}-\d{2,3}|beat|beats|win|wins|won|loss|lost|rout\w*|overtime|buzzer|triple-double|scores?|points)\b/i,
  ],
];

/** What happened, from an entry's words; the first kind that matches, in the order above. */
export function topicOf(text: string): TrendTopic {
  for (const [topic, re] of ZH_TOPIC) if (re.test(text)) return topic;
  for (const [topic, re] of EN_TOPIC) if (re.test(text)) return topic;
  return "other";
}

/** Reporters and official accounts: what they say is news. */
const REPORTER =
  /^(shams|charania|stein|windhorst|haynes|fischer|slater|amick|woj|wojnarowski|scotto|siegel|mcmenamin|givony|the athletic|espn|[^：:]{0,8}(官方|官宣|记者|队记|随队记者)|[勇湖凯火掘绿雷独快篮骑]记|nba官方|nba)$/i;
/** Polls, questions and fans' asides. */
const CHATTER_ZH =
  /你们觉得|你想|你认为|大家觉得|怎么看|如何评价|谁更|会不会|值不值|吗[?？]?$|[?？]$|晒|表情包|梗|名场面|搞笑|颜值|女友|妻子|生日|迈入\d+岁|穿搭|球鞋|发型|恶搞|演电影|整活|笑死|抽象|看房|合影/;
const CHATTER_EN = /\?$|\b(birthday|meme|reacts?|fans?|outfit|girlfriend|wife|lol)\b/i;

/** "Slater：追梦离队..." -> Slater and what he said: who is speaking, when the entry quotes someone. */
export function quoteOf(title: string): { speaker?: string; said: string } {
  const m = /^([^：:]{1,14})[：:]\s*(\S[\s\S]*)$/.exec(title.trim());
  return m ? { speaker: m[1].trim(), said: m[2] } : { said: title };
}

/**
 * How an entry says it: chatter (which wins), a report when a reporter or an official account says it, else
 * anyone else's words (a pundit, a player, the media's grades) are commentary.
 */
export function toneOf(title: string): TrendTone {
  const { speaker, said } = quoteOf(title);
  if (CHATTER_ZH.test(said) || CHATTER_EN.test(said)) return "chatter";
  if (speaker && REPORTER.test(speaker)) return "news";
  // "ESPN评级", "美媒晒...": the media's opinion, not news.
  if (/评级|评分|排名|排行|榜单|模拟|预测|盘点|晒/.test(said)) return "commentary";
  return speaker ? "commentary" : "plain";
}

/** Lists whose entries are only a name ("Draymond"): the name trends because of what happened to him. */
const NAME_ONLY: readonly PlatformId[] = ["x", "google", "bluesky"];

/** How hot an entry is on its list, 0 to about 1.5: its place, its replies on an NBA board, the list's reach. */
function strength(e: DigestInput): number {
  const place = 1 - (e.rank - 1) / Math.max(e.listSize, 1);
  const board = PLATFORMS[e.platform].nbaBoard;
  // Hupu's busiest threads have about 10,000 replies; a few hundred is an ordinary thread.
  const replies = e.heat ? Math.min(1, Math.log10(Math.max(e.heat, 1)) / 4) : place;
  // An NBA story on a list about everything is news in itself.
  const s = board ? 0.5 * place + 0.5 * replies : 0.6 + 0.4 * place;
  return s * PLATFORM_WEIGHT[e.platform];
}

const PLATFORM_WEIGHT: Record<PlatformId, number> = {
  hupu: 1,
  reddit: 1,
  douyin: 1.5,
  baidu: 1.5,
  toutiao: 1.5,
  bilibili: 1.2,
  x: 1.3,
  google: 1.3,
  bluesky: 1,
};

const TOPIC_POINTS: Record<TrendTopic, number> = {
  trade: 18,
  injury: 12,
  record: 12,
  game: 10,
  move: 10,
  controversy: 10,
  award: 6,
  other: 0,
};
const TONE_POINTS: Record<TrendTone, number> = { news: 4, plain: 0, commentary: -6, chatter: -14 };

/**
 * Whether an entry about `a` may be explained by news of `b`: 1 yes, 0 maybe, -1 no. A thread that says nothing of
 * what happened isn't about an injury report (it would have said so), but a name alone on X may well be.
 */
function compatible(a: TrendTopic, b: TrendTopic, nameOnly: boolean): number {
  // A column or a notes post explains a thread that says nothing of what happened no better than other news.
  if (a === b) return a === "other" ? 0 : 1;
  if (a === "other" && b === "injury" && !nameOnly) return -1;
  const pair = (x: TrendTopic, y: TrendTopic) => (a === x && b === y) || (a === y && b === x);
  if (pair("trade", "move")) return 1;
  if (pair("record", "game") || pair("award", "game")) return 1;
  if (pair("injury", "game")) return 0;
  if (a === "other" || b === "other" || a === "controversy" || b === "controversy") return 0;
  return -1;
}

interface Read extends DigestInput {
  topic: TrendTopic;
  tone: TrendTone;
  /** The players it is about: those it names, less the speakers. */
  subjects: string[];
  strength: number;
}

const HOUR = 3_600_000;

/**
 * The event that explains an entry, if any: about the same players (one of the event's first three when the entry
 * names one), or for an entry naming only teams the same teams and the same kind of thing; never one of an
 * incompatible kind (a trade thread isn't explained by an injury report). An entry that says nothing of what
 * happened ("other") is explained only by an event about its main player and something else it names, or, on the
 * lists of names (X), by the main news of that player. Chatter that says nothing of what happened (a birthday)
 * has none: the reason would be a guess. The best match wins: more of the same people, the same kind, a bigger
 * story, newer.
 */
function groundOf(entry: Read, events: GroundEvent[], now: number): GroundEvent | undefined {
  const nameOnly = NAME_ONLY.includes(entry.platform);
  if (entry.topic === "other" && entry.tone === "chatter") return undefined;
  let best: { e: GroundEvent; score: number } | undefined;
  for (const e of events) {
    const fit = compatible(entry.topic, e.topic, nameOnly);
    if (fit < 0) continue;
    const players = entry.subjects.filter((p) => e.players.includes(p)).length;
    const main = entry.subjects.some((p) => e.players.slice(0, 3).includes(p));
    const teams = entry.teams.filter((t) => e.teams.includes(t)).length;
    if (entry.subjects.length ? players === 0 : teams === 0 || fit < 1) continue;
    if (entry.topic === "other" && !(main && (nameOnly || players + teams >= 2))) continue;
    const fresh = 0.5 ** (Math.max(0, now - e.at) / (12 * HOUR));
    // His own story first: "詹姆斯打出用时最少的三双" is the game he led, not a trade story that names him third.
    const lead = entry.subjects.includes(e.players[0]) ? 3 : main ? 1 : 0;
    const score = 3 * players + lead + teams + 2 * fit + e.weight / 10 + 2 * fresh;
    if (!best || score > best.score) best = { e, score };
  }
  return best?.e;
}

/** Kinds of news that make one story together: a roster move and the talk around it; a game and what happened in it. */
const FAMILY: Record<TrendTopic, "roster" | "play" | undefined> = {
  trade: "roster",
  move: "roster",
  game: "play",
  record: "play",
  award: "play",
  injury: "play",
  controversy: "play",
  other: undefined,
};

/**
 * The events that are one story, each by its family's heaviest event: the outlets write a trade as many stories
 * (the report, the grades, the buyout talk after it), all about its two main players. Heaviest first, an event
 * joins the first family whose lead shares one of its two main players and whose kind fits (anything else, a
 * game's injury and records, or a move's trade talk); its own lead's players only, so a family doesn't grow from
 * one name to the next.
 */
export function familiesOf(events: GroundEvent[]): Map<string, string> {
  const families: { id: string; kind?: "roster" | "play"; keys: string[] }[] = [];
  const of = new Map<string, string>();
  for (const e of [...events].sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id))) {
    const kind = FAMILY[e.topic];
    const keys = e.players.slice(0, 2);
    const family = families.find((f) => (!kind || !f.kind || f.kind === kind) && f.keys.some((k) => keys.includes(k)));
    if (family) {
      family.kind ??= kind;
      of.set(e.id, family.id);
    } else {
      families.push({ id: e.id, kind, keys });
      of.set(e.id, e.id);
    }
  }
  return of;
}

/** Chinese titles alike enough to be one story: shared character pairs. "追梦结束14年勇士生涯" on two lists. */
export function alike(a: string, b: string): number {
  const pairs = (s: string) => {
    const t = s.replace(/[\s\p{P}]/gu, "").toLowerCase();
    return new Set(Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2)));
  };
  const [x, y] = [pairs(a), pairs(b)];
  if (!x.size || !y.size) return a.trim().toLowerCase() === b.trim().toLowerCase() ? 1 : 0;
  let shared = 0;
  for (const p of x) if (y.has(p)) shared++;
  return shared / (x.size + y.size - shared);
}

const SAME_TITLE = 0.6;

/** Most named first: by how many entries name them, then by where they first appear. */
function tally(lists: string[][]): string[] {
  const count = new Map<string, number>();
  for (const list of lists) for (const id of new Set(list)) count.set(id, (count.get(id) ?? 0) + 1);
  return [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)!);
}

/**
 * The trends: entries made into clusters (by the event that explains them, else by alike titles or, for a list
 * of names, the trend about that name), scored and ranked, hottest first.
 */
export function digestTrends(inputs: DigestInput[], events: GroundEvent[], ctx: DigestContext): TrendCluster[] {
  const read: Read[] = inputs.map((e) => {
    const speakers = new Set(e.speakers ?? []);
    return {
      ...e,
      topic: topicOf(e.title),
      tone: toneOf(e.title),
      subjects: e.players.filter((p) => !speakers.has(p)),
      strength: strength(e),
    };
  });
  // Hottest first, so each cluster's lead is its hottest entry and a name joins the hottest trend about it.
  read.sort((a, b) => b.strength - a.strength);

  const family = familiesOf(events);
  // By family; the anchor is the family's event its entries are most about (by their heat), which says best what
  // the trend is about.
  type Group = { id?: string; anchor?: GroundEvent; entries: Read[]; votes: Map<GroundEvent, number> };
  const groups: Group[] = [];
  const byAnchor = new Map<string, (typeof groups)[number]>();
  const later: Read[] = [];
  for (const entry of read) {
    const event = groundOf(entry, events, ctx.now);
    if (!event) {
      later.push(entry);
      continue;
    }
    // One trend for the whole family: the trade, its grades, the buyout talk after it.
    const id = family.get(event.id) ?? event.id;
    const group: Group = byAnchor.get(id) ?? { id, anchor: event, entries: [], votes: new Map() };
    if (!byAnchor.has(id)) {
      byAnchor.set(id, group);
      groups.push(group);
    }
    group.entries.push(entry);
    group.votes.set(event, (group.votes.get(event) ?? 0) + entry.strength);
    group.anchor = [...group.votes].sort((a, b) => b[1] - a[1] || b[0].weight - a[0].weight)[0][0];
  }
  for (const entry of later) {
    const same = groups.find((g) => g.entries.some((o) => alike(o.title, entry.title) >= SAME_TITLE));
    // A name alone on X joins the trend whose main player he is.
    const named =
      NAME_ONLY.includes(entry.platform) && entry.subjects.length
        ? groups.find((g) =>
            tally(g.entries.map((o) => o.subjects))
              .slice(0, 2)
              .includes(entry.subjects[0]),
          )
        : undefined;
    // Two unexplained threads about the same player and the same kind of thing ("詹姆斯迈入42岁", "詹姆斯的生日").
    // Or, unexplained, about the same player: news of him ("杨瀚森发展联盟22分", "杨瀚森被召回"), or chatter.
    const sameSubject = groups.find((g) => {
      const o = g.entries[0];
      if (g.anchor || o.subjects[0] === undefined || o.subjects[0] !== entry.subjects[0]) return false;
      const chatter = (x: Read) => x.tone === "chatter";
      return chatter(o) && chatter(entry)
        ? true
        : !chatter(o) && !chatter(entry) && o.topic !== "other" && entry.topic !== "other";
    });
    const group = same ?? sameSubject ?? named;
    if (group) group.entries.push(entry);
    else groups.push({ entries: [entry], votes: new Map() });
  }

  return groups
    .map(({ id, anchor, entries }) => {
      const lead = entries[0];
      const players = tally(entries.map((e) => e.subjects));
      const teams = tally(entries.map((e) => e.teams));
      const topic = anchor && lead.topic === "other" ? anchor.topic : lead.topic;
      // The cluster says it the best way any of its entries does.
      const tones: TrendTone[] = ["news", "plain", "commentary", "chatter"];
      const tone = tones.find((t) => entries.some((e) => e.tone === t))!;
      const [best, ...rest] = entries.map((e) => e.strength);
      const platforms = new Set(entries.map((e) => e.platform)).size;
      const heat =
        30 * best +
        8 *
          Math.min(
            3,
            rest.slice(0, 6).reduce((s, x) => s + x, 0),
          ) +
        6 * (platforms - 1);
      const star = Math.max(0, ...players.slice(0, 3).map((p) => (ctx.local?.(p) ? 80 : ctx.fame(p))));
      const who = players.length ? 12 * Math.min(1, star / 80) : teams.length ? 3 : -8;
      // Nothing explains it and its words say nothing happened ("sixers schedule"): little to go on.
      const ground = anchor ? 8 + Math.min(6, anchor.weight / 4) : topic === "other" && tone !== "news" ? -10 : 0;
      const score = Math.round((heat + who + TOPIC_POINTS[topic] + TONE_POINTS[tone] + ground) * 10) / 10;
      const cluster: TrendCluster = {
        id: id ?? `t:${lead.key}`,
        anchor: anchor?.id,
        topic,
        tone,
        score,
        low: tone === "chatter" || score < LOW_SCORE,
        entries: entries.map(({ platform, key, rank, title, url, heat, heatPlus }) => ({
          platform,
          key,
          rank,
          title,
          url,
          ...(heat !== undefined && { heat }),
          ...(heatPlus && { heatPlus }),
        })),
        players,
        teams,
      };
      return cluster;
    })
    .sort((a, b) => Number(a.low) - Number(b.low) || b.score - a.score);
}

/** Whether every entry of a trend is Hupu's. */
const hupuOnly = (c: TrendCluster) => c.entries.every((e) => e.platform === "hupu");

/**
 * The trends the page shows first and the rest, in order: the first `TOP_SIZE` that aren't low-signal, at most
 * `HUPU_TOP_CAP` of them only Hupu's (its board is all NBA, so it would fill the list), then everything else,
 * low-signal last.
 */
export function topTrends(clusters: TrendCluster[]): { top: TrendCluster[]; rest: TrendCluster[] } {
  const top: TrendCluster[] = [];
  let hupu = 0;
  for (const c of clusters) {
    if (top.length >= TOP_SIZE || c.low) continue;
    if (hupuOnly(c)) {
      if (hupu >= HUPU_TOP_CAP) continue;
      hupu++;
    }
    top.push(c);
  }
  const shown = new Set(top);
  return { top, rest: clusters.filter((c) => !shown.has(c)) };
}

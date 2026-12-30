import { describe, expect, it } from "vitest";
import {
  alike,
  type DigestInput,
  digestTrends,
  familiesOf,
  type GroundEvent,
  HUPU_TOP_CAP,
  quoteOf,
  TOP_SIZE,
  toneOf,
  topicOf,
  topTrends,
  type TrendCluster,
} from "@/features/trending/digest";
import type { PlatformId } from "@/features/trending/platforms";

const NOW = Date.UTC(2026, 11, 30, 11);
const HOUR = 3_600_000;

// ESPN ids.
const AD = "6583";
const DRAYMOND = "6589";
const PORZINGIS = "3102531";
const LEBRON = "1966";
const CURRY = "3975";
const FLAGG = "5041939";
const YANG = "5217746";
const MCGRADY = "532";
const WARRIORS = "9";
const WIZARDS = "27";
const SIXERS = "20";

const FAME: Record<string, number> = { [AD]: 51, [DRAYMOND]: 42, [LEBRON]: 115, [CURRY]: 78, [FLAGG]: 27, [YANG]: 9 };
const ctx = { fame: (id: string) => FAME[id] ?? 10, local: (id: string) => id === YANG, now: NOW };

const SIZE: Record<PlatformId, number> = {
  hupu: 20,
  douyin: 50,
  baidu: 50,
  toutiao: 50,
  bilibili: 50,
  reddit: 20,
  x: 50,
  google: 10,
  bluesky: 25,
};

let n = 0;
const entry = (
  platform: PlatformId,
  rank: number,
  title: string,
  who: { players?: string[]; teams?: string[]; speakers?: string[] } = {},
  heat?: number,
): DigestInput => ({
  platform,
  key: `${platform}:${title}`,
  rank,
  title,
  url: `https://example.test/${++n}`,
  heat,
  listSize: SIZE[platform],
  players: who.players ?? [],
  teams: who.teams ?? [],
  speakers: who.speakers,
});

const event = (id: string, over: Partial<GroundEvent>): GroundEvent => ({
  id,
  topic: "other",
  players: [],
  teams: [],
  at: NOW - 6 * HOUR,
  weight: 12,
  ...over,
});

// The site's stories on 30 December 2026, as the news job grounds the trends in them.
const EVENTS: GroundEvent[] = [
  event("story:trade", { topic: "trade", players: [AD, DRAYMOND, PORZINGIS], teams: [WARRIORS, WIZARDS], weight: 24 }),
  event("story:grades", { topic: "trade", players: [AD, LEBRON, DRAYMOND], teams: [WARRIORS, WIZARDS], weight: 15 }),
  event("story:buyout", { topic: "other", players: [DRAYMOND, AD, LEBRON], teams: [WIZARDS, SIXERS], weight: 14 }),
  event("story:curry-knee", { topic: "injury", players: [CURRY], teams: [WARRIORS], weight: 22 }),
  event("game:sixers-kings", { topic: "game", players: [LEBRON], teams: [SIXERS, "23"], weight: 14 }),
  event("story:steals", { topic: "record", players: [LEBRON, DRAYMOND], teams: [SIXERS], weight: 13 }),
  event("game:mavs-heat", { topic: "game", players: [FLAGG], teams: ["6", "14"], weight: 18 }),
];

// The hot lists that morning (Hupu's NBA board, Douyin, Bilibili, X), as the Trending page read them.
const LISTS: DigestInput[] = [
  entry(
    "hupu",
    1,
    "奇才将浓眉交易到勇士，得到追梦波神穆迪和2032勇士首轮签",
    { players: [AD, DRAYMOND], teams: [WIZARDS, WARRIORS] },
    13152,
  ),
  entry("hupu", 2, "BF：在库里时代，勇士共出现过4支阵容极其豪华的球队", { players: [CURRY], teams: [WARRIORS] }, 3164),
  entry(
    "hupu",
    3,
    "Aldridge：德雷蒙德-格林仍在努力消化被勇士交易的现实",
    { players: [DRAYMOND], teams: [WARRIORS] },
    2353,
  ),
  entry("hupu", 5, "A-史密斯：格林将被买断并加盟76人，这足以让76人夺冠", { teams: [SIXERS] }, 969),
  entry("hupu", 7, "大交易得到戴维斯，勇士是否已迈入争冠头号梯队？", { players: [AD], teams: [WARRIORS] }, 736),
  entry("hupu", 8, "詹姆斯打出个人职业生涯用时最少的三双，仅22分钟30秒", { players: [LEBRON] }, 733),
  entry("hupu", 12, "杨瀚森今日发展联盟上半场得到0分，下半场则砍下22分", { players: [YANG] }, 649),
  entry("hupu", 14, "续写传奇！太平洋时间进入12月30日，詹姆斯正式迈入42岁", { players: [LEBRON] }, 643),
  entry("hupu", 17, "开拓者官方：球队已经将杨瀚森从发展联盟召回", { players: [YANG], teams: ["22"] }, 590),
  entry("hupu", 18, "弗拉格全场29投13中，得到39分11篮板10助攻", { players: [FLAGG] }, 579),
  entry(
    "hupu",
    20,
    "麦迪：库里从未有过浓眉这样的内线，科尔可以大胆开发战术",
    { players: [MCGRADY, CURRY, AD], teams: [WARRIORS], speakers: [MCGRADY] },
    535,
  ),
  entry("douyin", 1, "追梦结束14年勇士生涯", { players: [DRAYMOND], teams: [WARRIORS] }, 11188140),
  entry("douyin", 4, "浓眉加盟勇士", { players: [AD], teams: [WARRIORS] }, 10962997),
  entry("bilibili", 2, "詹姆斯率76人狂胜国王43分", { players: [LEBRON], teams: [SIXERS, "23"] }, 900272),
  entry("bilibili", 6, "追梦浓眉互换东家谁赚了", { players: [DRAYMOND, AD] }, 697227),
  entry("bilibili", 47, "NBA球星在B站演电影", {}, 349913),
  entry("bilibili", 50, "追梦结束14年勇士生涯", { players: [DRAYMOND], teams: [WARRIORS] }, 316027),
  entry("x", 2, "Draymond", { players: [DRAYMOND] }, 188678),
  entry("x", 19, "Anthony Davis", { players: [AD] }, 84439),
  entry("x", 22, "Cooper Flagg", { players: [FLAGG] }, 25021),
  entry("x", 41, "Porzingis", { players: [PORZINGIS] }, 12636),
];

const byTitle = (clusters: TrendCluster[], title: string) =>
  clusters.find((c) => c.entries.some((e) => e.title === title));

describe("what a hot-list entry is about", () => {
  it.each([
    ["奇才将浓眉交易到勇士，得到追梦波神穆迪和2032勇士首轮签", "trade"],
    ["浓眉加盟勇士", "move"],
    ["开拓者官方：球队已经将杨瀚森从发展联盟召回", "move"],
    ["达斯蒂-梅：弗拉格肱二头肌的X光检查结果呈阴性", "injury"],
    ["詹姆斯打出个人职业生涯用时最少的三双，仅22分钟30秒", "record"],
    ["NBA：弗拉格超越东契奇，成为史上最年轻单月场均30+10球员", "record"],
    ["弗拉格全场29投13中，得到39分11篮板10助攻", "game"],
    ["杨瀚森今日发展联盟上半场得到0分，下半场则砍下22分", "game"],
    ["MVP五大候选人on-off净效率榜：弗拉格+22.3高居第一", "award"],
    ["Draymond", "other"],
    ["Cooper Flagg scores 39 in 2nd triple-double as Mavs beat Heat", "game"],
    ["LeBron James ties Gary Payton for fifth on the NBA's steals list", "record"],
  ])("%s is %s", (title, topic) => {
    expect(topicOf(title)).toBe(topic);
  });

  it.each([
    ["Shams：勇士曾计划休赛期同时得到詹姆斯和戴维斯，但未成功", "news"],
    ["Slater：追梦离队仍让勇士震惊，库里和科尔都在消化这件事", "news"],
    ["开拓者官方：球队已经将杨瀚森从发展联盟召回", "news"],
    ["勇记：勇士阵容腾出2个位置，德罗赞&布鲁斯-布朗是潜在人选", "news"],
    ["帕金斯：勇士还差一块拼图，预计截止日前会寻找角色球员", "commentary"],
    ["双赢？浓眉格林交易ESPN评级：勇士&奇才同为B+", "commentary"],
    ["76人记者：你们觉得德雷蒙德-格林加入76人怎么样？", "chatter"],
    ["BF：火箭预计会追求追梦，你想看到他和杜兰特重聚吗？", "chatter"],
    ["76人官方：提醒一下，今天是勒布朗-詹姆斯的生日", "chatter"],
    ["续写传奇！太平洋时间进入12月30日，詹姆斯正式迈入42岁", "chatter"],
    ["弗拉格全场29投13中，得到39分11篮板10助攻", "plain"],
  ])("%s is %s", (title, tone) => {
    expect(toneOf(title)).toBe(tone);
  });

  it("tells who is speaking from what he said", () => {
    expect(quoteOf("麦迪：库里从未有过浓眉这样的内线")).toEqual({
      speaker: "麦迪",
      said: "库里从未有过浓眉这样的内线",
    });
    expect(quoteOf("Shams: Warriors open to extension")).toEqual({
      speaker: "Shams",
      said: "Warriors open to extension",
    });
    expect(quoteOf("浓眉加盟勇士")).toEqual({ said: "浓眉加盟勇士" });
  });

  it("finds the same words on two lists", () => {
    expect(alike("追梦结束14年勇士生涯", "追梦结束14年勇士生涯")).toBe(1);
    expect(alike("追梦浓眉互换东家谁赚了", "勇士奇才交易谁赚谁亏")).toBeLessThan(0.6);
  });
});

describe("events that are one story", () => {
  it("puts a trade, its grades and the buyout talk after it together, and keeps a record and a game apart", () => {
    const family = familiesOf(EVENTS);
    expect(family.get("story:grades")).toBe("story:trade");
    expect(family.get("story:buyout")).toBe("story:trade");
    // LeBron is in the grades, but his record and his game are another story.
    expect(family.get("story:steals")).toBe("game:sixers-kings");
    expect(family.get("game:sixers-kings")).toBe("game:sixers-kings");
    expect(family.get("story:curry-knee")).toBe("story:curry-knee");
  });
});

describe("the trends", () => {
  const clusters = digestTrends(LISTS, EVENTS, ctx);

  it("makes the trade one trend across Hupu, Douyin, Bilibili and X", () => {
    const trade = byTitle(clusters, "奇才将浓眉交易到勇士，得到追梦波神穆迪和2032勇士首轮签")!;
    for (const title of [
      "追梦结束14年勇士生涯",
      "浓眉加盟勇士",
      "追梦浓眉互换东家谁赚了",
      "Aldridge：德雷蒙德-格林仍在努力消化被勇士交易的现实",
      "大交易得到戴维斯，勇士是否已迈入争冠头号梯队？",
      "Draymond",
      "Anthony Davis",
      "Porzingis",
    ])
      expect(
        trade.entries.map((e) => e.title),
        title,
      ).toContain(title);
    expect(trade.id).toBe("story:trade");
    expect(trade.anchor).toBe("story:trade");
    expect(trade.topic).toBe("trade");
    // The same words on Douyin and Bilibili are one more place, not one more trend.
    expect(trade.entries.filter((e) => e.title === "追梦结束14年勇士生涯")).toHaveLength(2);
    expect(clusters[0]).toBe(trade);
  });

  it("puts the hottest entry first: Douyin's top search over Hupu's top thread", () => {
    const trade = clusters[0];
    expect(trade.entries[0]).toMatchObject({ platform: "douyin", rank: 1 });
  });

  it("grounds a player's record in his game, not in a trade story that names him", () => {
    const game = byTitle(clusters, "詹姆斯打出个人职业生涯用时最少的三双，仅22分钟30秒")!;
    expect(game.anchor).toBe("game:sixers-kings");
    expect(game.entries.map((e) => e.title)).toContain("詹姆斯率76人狂胜国王43分");
  });

  it("keeps a birthday unexplained and low-signal, and apart from the game", () => {
    const birthday = byTitle(clusters, "续写传奇！太平洋时间进入12月30日，詹姆斯正式迈入42岁")!;
    expect(birthday.anchor).toBeUndefined();
    expect(birthday.low).toBe(true);
    expect(birthday.entries).toHaveLength(1);
  });

  it("keeps a thread that says nothing of an injury away from the injury report", () => {
    const era = byTitle(clusters, "BF：在库里时代，勇士共出现过4支阵容极其豪华的球队")!;
    expect(era.anchor).not.toBe("story:curry-knee");
  });

  it("leaves out the speaker: McGrady talking about Curry and Davis is about them", () => {
    const tmac = byTitle(clusters, "麦迪：库里从未有过浓眉这样的内线，科尔可以大胆开发战术")!;
    expect(tmac.players).not.toContain(MCGRADY);
  });

  it("puts two unexplained threads about the same player's news together", () => {
    const yang = byTitle(clusters, "杨瀚森今日发展联盟上半场得到0分，下半场则砍下22分")!;
    expect(yang.entries.map((e) => e.title)).toContain("开拓者官方：球队已经将杨瀚森从发展联盟召回");
    expect(yang.anchor).toBeUndefined();
    // A Chinese player counts as a star for Chinese readers.
    expect(yang.low).toBe(false);
  });

  it("joins a name on X to the trend about him", () => {
    const flagg = byTitle(clusters, "弗拉格全场29投13中，得到39分11篮板10助攻")!;
    expect(flagg.entries.map((e) => e.title)).toContain("Cooper Flagg");
  });

  it("ranks low-signal trends last", () => {
    const lows = clusters.filter((c) => c.low);
    expect(lows.map((c) => c.entries[0].title)).toEqual(
      expect.arrayContaining(["续写传奇！太平洋时间进入12月30日，詹姆斯正式迈入42岁", "NBA球星在B站演电影"]),
    );
    expect(clusters.slice(-lows.length)).toEqual(lows);
  });
});

describe("the first trends", () => {
  const cluster = (id: string, platforms: PlatformId[], score: number, low = false): TrendCluster => ({
    id,
    topic: "game",
    tone: "plain",
    score,
    low,
    entries: platforms.map((platform, i) => ({ platform, key: `${id}:${i}`, rank: i + 1, title: id, url: "" })),
    players: [],
    teams: [],
  });

  it(`shows ${TOP_SIZE} at most, ${HUPU_TOP_CAP} of them Hupu's alone, and no low-signal one`, () => {
    const clusters = [
      ...Array.from({ length: 8 }, (_, i) => cluster(`hupu${i}`, ["hupu"], 100 - i)),
      cluster("low", ["douyin"], 95, true),
      ...Array.from({ length: 8 }, (_, i) => cluster(`mixed${i}`, ["hupu", "x"], 80 - i)),
    ];
    const { top, rest } = topTrends(clusters);
    expect(top).toHaveLength(TOP_SIZE);
    expect(top.filter((c) => c.id.startsWith("hupu"))).toHaveLength(HUPU_TOP_CAP);
    expect(top.map((c) => c.id)).not.toContain("low");
    expect(rest).toHaveLength(clusters.length - TOP_SIZE);
    // The rest keep the ranking's order.
    expect(rest.map((c) => c.id)).toEqual(clusters.filter((c) => !top.includes(c)).map((c) => c.id));
  });

  it("shows fewer when few matter", () => {
    const { top, rest } = topTrends([cluster("a", ["x"], 50), cluster("b", ["hupu"], 10, true)]);
    expect(top.map((c) => c.id)).toEqual(["a"]);
    expect(rest.map((c) => c.id)).toEqual(["b"]);
  });
});

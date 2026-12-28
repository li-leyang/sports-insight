import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Game } from "@/lib/nba/types";
import { lexicon, matchNba, words } from "@/features/trending/match";
import { aboutAGame, storyGame } from "@/features/trending/story";
import { nbaTerms, type PlayerNames, type TeamNames } from "@/features/trending/terms";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const teamsFile: Record<string, { abbreviation: string; enShort: string; zh: string; zhShort: string }> =
  read("data/teams.json");
const nicknames: {
  teams: Record<string, { en: string[]; zh: string[]; zhAlt?: string[] }>;
  players: Record<string, { name: string; en: string[]; zh: string[] }>;
} = read("data/nicknames.json");
const allTime: { id: string; en: string; zh?: string; fame: number }[] = read("data/players-all-time.json").players;
const zhNames: Record<string, { zh: string }> = read("data/players-zh.json").players;
// The league's players, as the salary list has them, stand in for today's rosters.
const listed: { id: string; name: string }[] = read("data/salaries/2027.json").players;

const fame = new Map(allTime.map((p) => [p.id, p.fame]));
const coaches: Record<string, { headCoach?: { name: string; zh?: string } }> = read("data/team-coaches.json").teams;
const teams: TeamNames[] = Object.entries(teamsFile).map(([id, t]) => ({
  id,
  // ESPN has the full names; "LAL Lakers" stands in.
  name: `${t.abbreviation} ${t.enShort}`,
  enShort: t.enShort,
  zh: t.zh,
  zhShort: t.zhShort,
  coach: coaches[id]?.headCoach,
  nicknames: [
    ...(nicknames.teams[id]?.en ?? []),
    ...(nicknames.teams[id]?.zh ?? []),
    ...(nicknames.teams[id]?.zhAlt ?? []),
  ],
}));
const people = new Map<string, PlayerNames>();
const rostered = new Set(listed.map((p) => p.id));
for (const p of [...listed, ...Object.entries(nicknames.players).map(([id, n]) => ({ id, name: n.name }))])
  if (!people.has(p.id))
    people.set(p.id, {
      current: rostered.has(p.id),
      id: p.id,
      name: p.name,
      zh: zhNames[p.id]?.zh ?? allTime.find((a) => a.id === p.id)?.zh,
      fame: fame.get(p.id) ?? 0,
      nicknames: [...(nicknames.players[p.id]?.en ?? []), ...(nicknames.players[p.id]?.zh ?? [])],
    });
const lex = lexicon(nbaTerms(teams, [...people.values()], allTime));
const match = (text: string) => matchNba(text, lex);

describe("words", () => {
  it("splits hashtags and camelCase, strips accents", () => {
    expect(words("#NBAXmas Dončić LeBron")).toEqual(["nba", "xmas", "doncic", "lebron"]);
    expect(words("Gilgeous-Alexander")).toEqual(["gilgeous", "alexander"]);
  });
});

describe("NBA hot-list entries", () => {
  // Entries from the hot lists on 28 December 2026.
  it.each([
    ["开拓者队记质疑杨瀚森出场安排", ["22"], []],
    ["残阵雷霆爆冷击落火箭", ["25", "10"], []],
    ["科尔：追梦多次提出打替补，但我不会把他从首发阵容撤下", [], []],
    ["东契奇本赛季最多只能再缺席10场", [], ["3945274"]],
    ["Wemby", [], ["5104157"]],
    ["is lebron playing tonight", [], ["1966"]],
    ["Lakers", ["13"], []],
    ["#LakeShow", [], []],
    ["NBA常规赛", [], []],
    ["哈登全场15投9中，得到29分7助攻5篮板", [], ["3992"]],
    ["申京：归根结底，还是对手投进了太多不可思议的高难度进球", [], ["4871144"]],
    ["科尔：我们的计划是让库里在赛季后期具备出战背靠背的条件", ["9"], ["3975"]],
    ["Steph Curry drops 40 on Christmas", [], ["3975"]],
  ])("%s is about the NBA", (text, teamIds, playerIds) => {
    const m = match(text);
    expect(m, text).toBeDefined();
    for (const id of teamIds) expect(m!.teams).toContain(id);
    for (const id of playerIds) expect(m!.players).toContain(id);
  });

  it.each([
    "山东魏桥2026乒超男团夺冠",
    "拉什福德破门助曼联全取三分",
    "青稚获刺激杯FMVP",
    "火箭发射成功",
    "太阳能板价格回落",
    "TES官宣JackeyLove离队",
    "Chiefs",
    "Deebo",
    "Jets",
    "Cade Klubnik",
    "欧文",
    "Josh Allen",
    "Heat wave warning",
    "Jaguars",
    "Kings",
    "James",
    "#JAXvsDAL",
    "Travis Kelce's gesture at Nick Bosa",
    "幽门螺杆菌致癌量排第一",
  ])("%s is not", (text) => {
    expect(match(text)).toBeUndefined();
  });

  it("takes news headlines only as backing for a name in the entry itself", () => {
    expect(
      matchNba("2027 state minimum wage increases", lex, false, "Minneapolis and St. Paul raise pay"),
    ).toBeUndefined();
    expect(matchNba("mt rose avalanche", lex, false, "Avalanche closes Mount Rose Highway")).toBeUndefined();
    expect(matchNba("Heat", lex, false, "Miami Heat beat the Knicks")?.teams).toEqual(["14"]);
    expect(matchNba("Heat", lex, false, "Heat wave hits Texas")).toBeUndefined();
  });

  it("finds only current players by surname", () => {
    expect(matchNba("极致复古风！阿伦穿着匡威帆布鞋出战今日比赛", lex, true)?.players).not.toContain("9");
    expect(matchNba("卡特-布莱恩特全场得到21分3板2助", lex, true)?.players).not.toContain("110");
  });

  it("tags an NBA board's entries even without a name", () => {
    expect(matchNba("火箭本赛季场均得分联盟第一", lex, true)?.teams).toEqual(["10"]);
    expect(matchNba("今晚的比赛太精彩了", lex, true)).toEqual({ teams: [], players: [] });
  });

  it("puts a name inside a longer one with the longer one", () => {
    expect(match("詹姆斯·哈登三双")!.players).toEqual(["3992"]);
  });
});

describe("the game behind a story", () => {
  const now = Date.parse("2026-12-28T04:00:00Z");
  const game = (id: string, home: string, away: string, date: string, state: "pre" | "in" | "post") =>
    ({
      id,
      date,
      state,
      name: id,
      statusDetail: "",
      neutralSite: false,
      broadcasts: [],
      home: { team: { id: home, abbreviation: home, name: home, shortName: home, logo: "" }, score: 100 },
      away: { team: { id: away, abbreviation: away, name: away, shortName: away, logo: "" }, score: 90 },
    }) as unknown as Game;
  const games = [
    game("last-week", "25", "10", "2026-12-20T01:00:00Z", "post"),
    game("rockets-thunder", "25", "10", "2026-12-27T01:00:00Z", "post"),
    game("rockets-tonight", "10", "6", "2026-12-28T01:00:00Z", "in"),
    game("thunder-tomorrow", "25", "5", "2026-12-29T01:00:00Z", "pre"),
    game("next-week", "12", "13", "2027-01-04T01:00:00Z", "pre"),
  ];

  it("is between two teams it names first, then one going on, then the nearest", () => {
    expect(storyGame(["10", "25"], games, now)?.id).toBe("rockets-thunder");
    expect(storyGame(["10"], games, now)?.id).toBe("rockets-tonight");
    expect(storyGame(["25"], games, now)?.id).toBe("thunder-tomorrow");
  });

  it("is none when the team plays neither in the last day and a half nor the next day", () => {
    expect(storyGame(["13"], games, now)).toBeUndefined();
    expect(storyGame([], games, now)).toBeUndefined();
  });
});

describe("a story about a game", () => {
  it.each([
    "杨瀚森全场1投1中，得到2分1篮板1盖帽",
    "火箭今日全员健康出战，但以17分分差输给9人伤缺的雷霆",
    "詹姆斯因背部伤势，缺席今日对阵快船的比赛",
    "杨瀚森登场即送大帽",
    "Steph Curry drops 40 in the win",
  ])("%s is", (title) => expect(aboutAGame(title)).toBe(true));

  it.each([
    "卢谈16年总决赛：1-3落后时詹姆斯扛起全队",
    "第一次见:老詹发布父子同台的广告短片，外网评论区吵翻天",
    "美媒晒本赛季一阵、二阵预测：弗拉格跻身一阵",
    "BR晒三方交易方案：将米切尔送往篮网",
    "哈登生涯面对特雷-杨13胜0负",
    "Lakers trade for a center before the deadline",
    "keaton wagler",
  ])("%s isn't", (title) => expect(aboutAGame(title)).toBe(false));

  it("can be told by Google's news headlines", () => {
    expect(aboutAGame("stephen curry", "Warriors survive Curry injury scare in victory over Wolves")).toBe(true);
  });
});

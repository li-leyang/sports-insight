import { describe, expect, it } from "vitest";
import {
  birthdayNear,
  contractLine,
  easternDay,
  type GameFacts,
  groundingText,
  type MoveFacts,
  moveStatusZh,
  type TeamFacts,
  tipOffLine,
} from "@/features/prep/grounding";

const team = (over: Partial<TeamFacts>): TeamFacts => ({
  id: "13",
  name: "Los Angeles Lakers",
  zh: "洛杉矶湖人",
  abbreviation: "LAL",
  lastGames: [],
  players: [],
  transactions: [],
  ...over,
});

const facts: GameFacts = {
  id: "401910219",
  date: "2026-12-30T03:30:00Z",
  state: "pre",
  venue: "Crypto.com Arena",
  city: "Los Angeles",
  neutralSite: false,
  broadcasts: ["ESPN"],
  home: team({
    record: { overall: "20-10", home: "12-3", road: "8-7" },
    rank: { conference: "west", seed: 3, division: "Pacific", divisionRank: 1 },
    standing: { gamesBehind: "2.5", streak: "W3", lastTen: "7-3" },
    coach: { name: "JJ Redick", zh: "JJ·雷迪克" },
    restDays: 1,
    lastGames: [{ day: "2026-12-28", opponent: "金州勇士", home: false, won: true, score: "118-110" }],
    season: { games: 30, pts: 117.25, oppPts: 112, netRtg: 4.04, pace: 99.1 },
    players: [
      {
        id: "1966",
        name: "LeBron James",
        zh: "勒布朗·詹姆斯",
        jersey: "23",
        position: "F",
        age: 41,
        birthDate: "1984-12-30",
        injury: "Day-To-Day",
        startedLastGame: true,
        season: { games: 25, min: 34.2, pts: 25.04, reb: 7.5, ast: 8.1, fgPct: 51.2, tpPct: 38 },
      },
    ],
    transactions: [{ day: "2026-12-20", note: "Signed G Someone to a 10-day contract." }],
  }),
  away: team({ id: "10", name: "Houston Rockets", zh: "休斯顿火箭", abbreviation: "HOU" }),
  series: [{ day: "2026-11-02", home: "休斯顿火箭", away: "洛杉矶湖人", score: "101-99" }],
  moves: [],
  milestones: ["勒布朗·詹姆斯（LeBron James）生涯得分 43,000，再有 100 就超越 某某，升至历史第 1"],
  missing: ["近5场数据"],
};

describe("prep grounding", () => {
  const text = groundingText(facts);

  it("names the game, its time in the league's and Beijing time, and where to watch", () => {
    expect(text).toContain("- 对阵：休斯顿火箭 客场挑战 洛杉矶湖人（Houston Rockets @ Los Angeles Lakers）");
    expect(text).toContain("- 开球：美东时间 2026年12月29日周二 22:30（北京时间 2026年12月30日周三 11:30）");
    expect(text).toContain("- 球馆：Crypto.com Arena，Los Angeles");
    expect(text).toContain("- 转播：ESPN");
    expect(text).toContain("https://www.espn.com/nba/game/_/gameId/401910219");
  });

  it("gives each team's record, rank, form, rest, numbers, roster and moves", () => {
    expect(text).toContain("## 主队：洛杉矶湖人（Los Angeles Lakers，LAL）");
    expect(text).toContain("- 战绩：总战绩 20-10，主场 12-3，客场 8-7");
    expect(text).toContain("- 排名：西部第3，Pacific 赛区第1，落后西部榜首 2.5 个胜场");
    expect(text).toContain("- 走势：当前 W3，近10场 7-3");
    expect(text).toContain("- 主教练：JJ·雷迪克（JJ Redick）");
    expect(text).toContain("- 休息：距上一场 1 天（背靠背）");
    expect(text).toContain("场均得分 117.3，失分 112.0，净效率 +4.0，回合数 99.1");
    expect(text).toContain("  - 2026-12-28 客场挑战 金州勇士：胜 118-110");
    expect(text).toContain(
      "- 勒布朗·詹姆斯（LeBron James） | #23 | F | 41岁 | 上场首发 | 伤病状态：Day-To-Day | 1 天后生日",
    );
    expect(text).toContain("本赛季：25场 34.2分钟 25.0分 7.5板 8.1助 命中率 51.2% 三分 38.0%；近5场：-");
    expect(text).toContain("  - 2026-12-20：Signed G Someone to a 10-day contract.");
    expect(text).toContain("## 客队：休斯顿火箭（Houston Rockets，HOU）");
  });

  it("lists the season series, milestones and what couldn't be read", () => {
    expect(text).toContain("## 本赛季交手\n- 2026-11-02 洛杉矶湖人 @ 休斯顿火箭：101-99");
    expect(text).toContain("升至历史第 1");
    expect(text).toContain("- 近5场数据（不代表没有，请自行检索核实）");
    expect(text).not.toMatch(/\n\n\n/);
  });

  it("flags birthdays within a week of the game, in the league's calendar", () => {
    expect(easternDay(facts.date)).toBe("2026-12-29");
    expect(birthdayNear("1990-12-29", facts.date)).toBe("比赛当天生日");
    expect(birthdayNear("1990-01-02", facts.date)).toBe("4 天后生日");
    expect(birthdayNear("1990-12-25", facts.date)).toBe("4 天前刚过生日");
    expect(birthdayNear("1990-06-01", facts.date)).toBeUndefined();
    expect(tipOffLine(facts.date)).toMatch(/^美东时间 2026年12月29日周二 22:30/);
  });
});

describe("prep grounding: recent moves", () => {
  // The Anthony Davis trade of 29 December 2026, as the brief had it before ESPN's transactions listed it.
  const trade: MoveFacts = {
    topic: "trade",
    status: "insider",
    reporter: "Shams Charania",
    day: "2026-12-29",
    teams: ["金州勇士", "华盛顿奇才"],
    headline: "Sources: Warriors land Anthony Davis, ship Draymond Green to Wizards",
    players: [
      {
        name: "Anthony Davis",
        zh: "安东尼·戴维斯",
        team: "华盛顿奇才",
        salary: 54126450,
        later: [{ end: 2028, salary: 58456566, option: "player" }],
        season: { games: 27, min: 34.5, pts: 25.2, reb: 11.4, ast: 3.1 },
      },
      { name: "Moses Moody", team: "金州勇士", salary: 11574075 },
    ],
    sources: [
      {
        outlet: "Hoops Rumors",
        day: "2026-12-29",
        title: "Wizards To Trade Anthony Davis To Warriors",
        reporter: "Shams Charania",
        text: "The Wizards are trading Anthony Davis to Golden State, reports Shams Charania of ESPN (Twitter link).",
      },
    ],
  };
  const text = groundingText({
    ...facts,
    moves: [trade, { ...trade, topic: "signing", status: "rumor", reporter: undefined, players: [], sources: [] }],
    cap: {
      lines: { season: "2026-27", cap: 164961000, tax: 200428000, firstApron: 209015000, secondApron: 221686000 },
      teams: [{ team: "金州勇士", payroll: 212000000, over: "第一土豪线", next: { line: "第二土豪线", by: 9686000 } }],
    },
  });

  it("says how sure each move is: Shams's report is not a rumor, and not official either", () => {
    expect(text).toContain("## 近期交易与签约（近 14 天；ESPN 官方交易记录常滞后一两天");
    expect(text).toContain(
      "### 1. 交易 · Shams Charania 报道（ESPN 首席 NBA 内幕记者首发，视为已达成，不是传闻；尚待官方确认） · 首次报道 2026-12-29",
    );
    expect(text).toContain("### 2. 签约 · 传闻（未注明信源）");
    expect(moveStatusZh({ status: "official" })).toContain("官方");
    expect(moveStatusZh({ status: "reported", reporter: "Marc Stein" })).toBe("据 Marc Stein 报道（尚待官方确认）");
  });

  it("gives the outlets' own words, and each player's team, contract and season", () => {
    expect(text).toContain("- 涉及球队：金州勇士、华盛顿奇才");
    expect(text).toContain(
      "  - 安东尼·戴维斯（Anthony Davis） | ESPN 名单当前球队：华盛顿奇才 | 合同：本赛季 $54,126,450；2027-28 $58,456,566（球员选项） | 本赛季：27场 34.5分钟 25.2分 11.4板 3.1助",
    );
    expect(text).toContain("  - Moses Moody | ESPN 名单当前球队：金州勇士 | 合同：本赛季 $11,574,075（本赛季后到期）");
    expect(text).toContain(
      "  - Hoops Rumors（2026-12-29，Shams Charania）《Wizards To Trade Anthony Davis To Warriors》：The Wizards are trading",
    );
  });

  it("puts the payrolls against the cap lines", () => {
    expect(text).toContain(
      "- 2026-27 赛季工资帽线：工资帽 $164,961,000，奢侈税线 $200,428,000，第一土豪线 $209,015,000，第二土豪线 $221,686,000",
    );
    expect(text).toContain("- 金州勇士：总薪资 $212,000,000，已超过第一土豪线，距第二土豪线还有 $9,686,000");
    expect(text).not.toMatch(/\n\n\n/);
  });

  it("writes no moves section without moves", () => {
    expect(groundingText(facts)).not.toContain("近期交易与签约");
    expect(contractLine({})).toBeUndefined();
    expect(
      contractLine({ salary: 1000, later: [{ end: 2028, salary: 2000, option: "team", guarantee: "none" }] }),
    ).toBe("本赛季 $1,000；2027-28 $2,000（球队选项，非保障）");
  });
});

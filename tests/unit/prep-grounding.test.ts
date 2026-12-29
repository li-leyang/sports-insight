import { describe, expect, it } from "vitest";
import {
  birthdayNear,
  easternDay,
  type GameFacts,
  groundingText,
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

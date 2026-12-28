/**
 * The names the NBA matcher looks for (see match.ts), from teams, players and the nicknames fans use. Pure,
 * unit tested in tests/unit/trending.test.ts; trending/api.ts feeds it the league's current rosters.
 */
import type { Term } from "./match";

/** League words. "NBA" is enough on its own; the rest are used in other sports too. */
const LEAGUE: Term[] = [
  { text: "NBA" },
  { text: "美职篮" },
  ...[
    "篮球",
    "季后赛",
    "总决赛",
    "常规赛",
    "全明星",
    "选秀",
    "交易截止",
    "MVP",
    "FMVP",
    "总冠军",
    "三分",
    "扣篮",
    "绝杀",
    "三双",
    "首发",
    "替补",
    "场均",
    "胜场",
    "篮板",
    "盖帽",
    "basketball",
    "playoffs",
    "all-star",
    "trade deadline",
    "triple-double",
    "buzzer beater",
  ].map((text) => ({ text, weak: true })),
];

/** Team names that are everyday words or another team's (Tottenham's Spurs, the NHL's Kings, Wolverhampton's 狼队). */
const WEAK_TEAM = new Set([
  ...["Hawks", "Hornets", "Bulls", "Heat", "Magic", "Jazz", "Thunder", "Kings", "Suns", "Nets", "Bucks"],
  ...["Rockets", "Wizards", "Warriors", "Spurs", "Blazers", "Trail Blazers", "Pistons", "Nuggets", "C's"],
  ...["Showtime", "Purple and Gold", "Celts"],
  ...["老鹰", "黄蜂", "公牛", "骑士", "掘金", "活塞", "勇士", "火箭", "灰熊", "热火", "雷霆", "魔术", "太阳"],
  ...["开拓者", "拓荒者", "国王", "帝王", "爵士", "奇才", "巫师", "鹈鹕", "独行侠", "小牛", "猛龙", "暴龙"],
  ...["狼队", "灰狼", "木狼", "圣城", "金块", "快艇", "公鹿", "尼克", "哈士奇", "破船", "高原魔鬼主场"],
]);

/** Player nicknames that are everyday words, films or another athlete's ("Deebo" is also an NFL receiver). */
const WEAK_NICKNAME = new Set([
  ...["Bron", "Russ", "Brodie", "Dame", "PG-13", "Ant", "Ant-Man", "Dray", "JT", "KD", "AD", "KAT", "MJ"],
  ...["Spida", "Blue Arrow", "Deebo", "Air Jordan", "AI", "Magic", "Flash", "Superman", "Cap", "KG", "Melo"],
  ...["Manu", "Board Man", "Uncle Drew", "Steph"],
  ...["小学生", "可爱", "死神", "大帝", "外星人", "胖虎", "答案", "真理", "甜瓜", "小巨人", "飞人", "魔兽"],
  ...["大鸟", "邮差", "闪电侠", "魔术师", "君子", "龙王", "妖刀", "风之子", "天勾", "狼王", "大虫", "飞猪"],
  ...["石佛", "大胡子", "小飞侠", "大鲨鱼", "泡椒", "华子", "追梦", "大梦", "亚历山大", "浓眉", "小卡"],
  ...["阿杜", "巴神", "德国战车", "小皇帝", "萌神", "大姚", "唐斯"],
]);

/** Chinese surnames shared with famous people outside basketball: 欧文 is also Michael Owen, 比尔 is Bill. */
const WEAK_ZH_SURNAME = new Set(["欧文", "比尔", "格林", "布朗", "杨"]);

/** Surnames that are everyday English words or another public figure's. */
const COMMON_WORD = new Set([
  ...["smart", "towns", "monk", "hart", "bane", "looney", "booker", "holiday", "ball", "paul", "rose", "love"],
  ...["wall", "west", "hill", "price", "rice", "battle", "house", "little", "strong", "early", "wood", "banks"],
  ...["lane", "noel", "case", "mann", "cash", "king", "best", "may"],
]);

export interface TeamNames {
  id: string;
  /** "Los Angeles Lakers". */
  name: string;
  /** "Lakers". */
  enShort: string;
  zh: string;
  zhShort: string;
  nicknames: string[];
  /** The head coach: what he says is news about the team. */
  coach?: { name: string; zh?: string };
}

export interface PlayerNames {
  id: string;
  name: string;
  zh?: string;
  /** Wikipedia editions with an article on him: how famous he is. */
  fame: number;
  nicknames: string[];
  /**
   * On a roster now. Only current players are found by surname or first name: today's "阿伦" is Jarrett
   * Allen, not Ray Allen. Retired stars count by full name and nickname.
   */
  current: boolean;
}

/** "破船（调侃）" -> "破船": a nickname without the note on how it's used. */
const bare = (nickname: string) => nickname.replace(/[（(].*?[）)]/g, "").trim();

const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv)$/i;
const parts = (name: string) => name.split(/\s+/).filter((w) => !SUFFIX.test(w));

/**
 * Every name to look for.
 * A player's full name is strong.
 * His surname alone counts when he is well known (on 20 or more Wikipedias) and the name is rare in NBA
 * history: no more than two players ever, or up to six when he is at least twice as famous as the rest
 * ("Curry").
 * A first name counts alone only for the biggest stars (40 or more Wikipedias), when no one else in NBA history
 * has had it and it is four letters or more ("LeBron", "Giannis", not "Ja" or "Cade").
 * In Chinese, the surname follows the English one, unless it is also a famous name outside basketball (欧文 is
 * Michael Owen too); then, like the biggest stars' common surnames (詹姆斯), it is weak.
 */
export function nbaTerms(
  teams: TeamNames[],
  players: PlayerNames[],
  history: readonly { en: string; fame: number }[],
): Term[] {
  const terms: Term[] = [...LEAGUE];
  for (const t of teams) {
    const entity = { kind: "team" as const, id: t.id };
    for (const text of [t.name, t.zh, `${t.zhShort}队`]) terms.push({ text, entity });
    for (const text of [t.enShort, t.zhShort, ...t.nicknames.map(bare)])
      terms.push({ text, entity, weak: WEAK_TEAM.has(text) });
    if (t.coach) {
      // "Steve Kerr" and "史蒂夫·科尔" are enough; "Kerr" and "科尔" alone could be anyone.
      terms.push({ text: t.coach.name, entity });
      const last = parts(t.coach.name).at(-1)!;
      if (parts(t.coach.name).length > 1) terms.push({ text: last, entity, weak: true });
      if (t.coach.zh) {
        terms.push({ text: t.coach.zh, entity });
        const zhLast = t.coach.zh.split("·").at(-1)!;
        if (zhLast !== t.coach.zh && zhLast.length >= 2) terms.push({ text: zhLast, entity, weak: true });
      }
    }
  }

  const byLast = new Map<string, number[]>();
  const firstCount = new Map<string, number>();
  for (const p of history) {
    const w = parts(p.en.toLowerCase());
    if (w.length < 2) continue;
    byLast.set(w.at(-1)!, [...(byLast.get(w.at(-1)!) ?? []), p.fame]);
    firstCount.set(w[0], (firstCount.get(w[0]) ?? 0) + 1);
  }
  const rareSurname = (last: string, fame: number) => {
    const others = [...(byLast.get(last) ?? [])].sort((a, b) => b - a);
    // He is in the history list himself; take him out once.
    const i = others.indexOf(fame);
    if (i !== -1) others.splice(i, 1);
    return others.length <= 1 || (others.length <= 5 && fame >= 2 * others[0]);
  };

  for (const p of players) {
    const entity = { kind: "player" as const, id: p.id };
    terms.push({ text: p.name, entity });
    if (p.zh) terms.push({ text: p.zh, entity });
    for (const nickname of p.nicknames.map(bare)) {
      const weak = WEAK_NICKNAME.has(nickname) || nickname.startsWith("The ") || /^[A-Za-z]{1,2}$/.test(nickname);
      terms.push({ text: nickname, entity, weak });
    }
    const en = parts(p.name);
    const zh = p.zh?.split("·") ?? [];
    if (!p.current || en.length < 2 || p.fame < 20) continue;
    const last = en.at(-1)!.toLowerCase();
    const strongLast = last.length >= 4 && !COMMON_WORD.has(last) && rareSurname(last, p.fame);
    if (strongLast) terms.push({ text: en.at(-1)!, entity });
    const zhLast = zh.length > 1 ? zh.at(-1)! : undefined;
    if (zhLast && zhLast.length >= 2) {
      const strong = strongLast && !WEAK_ZH_SURNAME.has(zhLast);
      // The biggest stars' common surnames still point to them, next to another NBA word ("詹姆斯").
      if (strong || rareSurname(last, p.fame) || p.fame >= 50) terms.push({ text: zhLast, entity, weak: !strong });
    }
    if (p.fame >= 40 && en[0].length >= 4 && firstCount.get(en[0].toLowerCase()) === 1) {
      terms.push({ text: en[0], entity });
      if (zh.length > 1 && zh[0].length >= 2) terms.push({ text: zh[0], entity });
    }
  }
  return terms;
}

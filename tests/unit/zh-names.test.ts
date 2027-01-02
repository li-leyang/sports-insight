import { describe, expect, it } from "vitest";
import { siteZhNames } from "@/i18n/site-zh-names";
import { buildZhNames, glossaryOf, nameKey, withZhNames } from "@/i18n/zh-names";

const names = buildZhNames({
  players: [
    { id: "1966", en: "LeBron James", zh: "勒布朗·詹姆斯", current: true },
    { id: "3059318", en: "Joel Embiid", zh: "乔尔·恩比德", current: true },
    { id: "3136195", en: "Karl-Anthony Towns", zh: "卡尔-安东尼·唐斯", current: true },
    { id: "3945274", en: "Luka Dončić", zh: "卢卡·东契奇", current: true },
    { id: "4277905", en: "Jaren Jackson Jr.", zh: "小贾伦·杰克逊", current: true },
    { id: "1", en: "Gary Payton", zh: "加里·佩顿", current: false, fame: 60 },
    { id: "2", en: "Gary Payton II", zh: "小加里·佩顿", current: true },
    { id: "3", en: "Jalen Williams", zh: "杰伦·威廉姆斯", current: true },
    { id: "4", en: "Jaylin Williams", zh: "杰林·威廉姆斯", current: true },
    { id: "5", en: "Kenneth Green", zh: "肯尼·格林", current: false, fame: 3 },
    { id: "6", en: "Kenneth Green", zh: "肯·格林", current: false, fame: 3 },
    { id: "7", en: "Magic Johnson", zh: "魔术师约翰逊", current: false, fame: 90 },
    { id: "8", en: "Seth Curry", zh: "赛斯·库里", current: true },
    { id: "3975", en: "Stephen Curry", zh: "斯蒂芬·库里", current: true },
  ],
  teams: [
    { id: "18", name: "New York Knicks", enShort: "Knicks", zh: "纽约尼克斯", zhShort: "尼克斯" },
    { id: "20", name: "Philadelphia 76ers", enShort: "76ers", zh: "费城76人", zhShort: "76人", aliases: ["Sixers"] },
    { id: "19", name: "Orlando Magic", enShort: "Magic", zh: "奥兰多魔术", zhShort: "魔术" },
    { id: "22", name: "Portland Trail Blazers", enShort: "Trail Blazers", zh: "波特兰开拓者", zhShort: "开拓者" },
  ],
  formerTeams: { "Seattle SuperSonics": "西雅图超音速" },
  headCoaches: [{ name: "J. B. Bickerstaff", zh: "J·B·比克斯塔夫" }],
});

const zh = (text: string, context = {}) => withZhNames(text, names, context);

describe("withZhNames", () => {
  it("puts in the site's names for players and teams, without spaces next to Chinese", () => {
    expect(zh("Stephen A. Smith 称 LeBron James 为“长青史上最佳”")).toBe(
      "Stephen A. Smith 称勒布朗·詹姆斯为“长青史上最佳”",
    );
    expect(zh("Stephen A. Smith 担心 76ers 的阵容深度，但预测只要 Joel Embiid 恢复七成状态，76ers 就能夺冠。")).toBe(
      "Stephen A. Smith 担心76人的阵容深度，但预测只要乔尔·恩比德恢复七成状态，76人就能夺冠。",
    );
    expect(zh("Brian Windhorst 认为 Knicks 必须接受 Karl-Anthony Towns 的续约")).toBe(
      "Brian Windhorst 认为尼克斯必须接受卡尔-安东尼·唐斯的续约",
    );
    expect(zh("New York Knicks 与 Philadelphia 76ers 达成交易")).toBe("纽约尼克斯与费城76人达成交易");
    expect(zh("Sixers 和 Trail Blazers 都有意")).toBe("76人和开拓者都有意");
    expect(zh("当年的 Seattle SuperSonics 夺冠")).toBe("当年的西雅图超音速夺冠");
  });

  it("finds a name written right against Chinese, without spaces", () => {
    expect(zh("LeBron James与纳帕酒庄达成新合作")).toBe("勒布朗·詹姆斯与纳帕酒庄达成新合作");
    expect(zh("媒体称LeBron James为历史最佳")).toBe("媒体称勒布朗·詹姆斯为历史最佳");
  });

  it("keeps a space next to a word that isn't Chinese", () => {
    expect(zh("据 ESPN 报道 Knicks 官宣")).toBe("据 ESPN 报道尼克斯官宣");
    expect(zh("Knicks vs Sixers：谁更强")).toBe("尼克斯 vs 76人：谁更强");
  });

  it("matches accents, initials and suffixes as people write them", () => {
    expect(zh("Luka Doncic 砍下三双")).toBe("卢卡·东契奇砍下三双");
    expect(zh("J.B. Bickerstaff 和 J. B. Bickerstaff 是同一人")).toBe("J·B·比克斯塔夫和J·B·比克斯塔夫是同一人");
    expect(zh("Jaren Jackson Jr. 与 Jaren Jackson 都是他")).toBe("小贾伦·杰克逊与小贾伦·杰克逊都是他");
    // "Gary Payton" is his father, not Gary Payton II.
    expect(zh("Gary Payton II 防守出色，Gary Payton 是名人堂成员")).toBe("小加里·佩顿防守出色，加里·佩顿是名人堂成员");
  });

  it("turns a possessive into 的", () => {
    expect(zh("LeBron James's 伤病")).toBe("勒布朗·詹姆斯的伤病");
    expect(zh("LeBron James’s 伤病")).toBe("勒布朗·詹姆斯的伤病");
    expect(zh("Knicks' 阵容")).toBe("尼克斯的阵容");
    expect(zh("LeBron James's 的伤病")).toBe("勒布朗·詹姆斯的伤病");
  });

  it("matches whole names only, the longest first", () => {
    expect(zh("Magic Johnson 和 Magic 的渊源")).toBe("魔术师约翰逊和魔术的渊源");
    // Jalen and Jaylin Williams are two players; "LeBron James-led" isn't his name on its own.
    expect(zh("Jaylin Williams 替补登场")).toBe("杰林·威廉姆斯替补登场");
    expect(zh("LeBron James-led 湖人")).toBe("LeBron James-led 湖人");
    expect(zh("LeBron Jameson 出场")).toBe("LeBron Jameson 出场");
    expect(zh("knicks 球迷")).toBe("knicks 球迷");
    expect(zh("#Knicks 话题和 @Knicks 账号")).toBe("#Knicks 话题和 @Knicks 账号");
  });

  it("leaves a name two people share in English", () => {
    expect(zh("Kenneth Green 入选")).toBe("Kenneth Green 入选");
  });

  it("replaces a surname or first name alone only for the item's own players, and only when unambiguous", () => {
    const take = { players: ["3136195"], teams: ["18"] };
    expect(
      zh("Brian Windhorst 认为 Knicks 必须接受 Karl-Anthony Towns 的续约，因为 Towns 的身价只升不降。", take),
    ).toBe("Brian Windhorst 认为尼克斯必须接受卡尔-安东尼·唐斯的续约，因为唐斯的身价只升不降。");
    // Without the item's players, a bare surname stays.
    expect(zh("因为 Towns 的身价只升不降")).toBe("因为 Towns 的身价只升不降");
    // Two Currys in the item: "Curry" alone could be either; first names still tell them apart.
    expect(zh("Curry 和 Seth 都进了三分", { players: ["3975", "8"] })).toBe("Curry 和赛斯都进了三分");
    expect(zh("LeBron 复出", { players: ["1966"] })).toBe("勒布朗复出");
    // Next to another name, it is someone else's: Dell Curry, Stephen A. Smith.
    expect(zh("Dell Curry 和 Stephen A. Smith 都在场", { players: ["3975"] })).toBe(
      "Dell Curry 和 Stephen A. Smith 都在场",
    );
  });

  it("never touches URLs, link targets, code or an English quotation", () => {
    expect(zh("详见 https://www.espn.com/nba/LeBron-James 和 [LeBron James 专访](https://x.com/LeBron James)")).toBe(
      "详见 https://www.espn.com/nba/LeBron-James 和 [勒布朗·詹姆斯专访](https://x.com/LeBron James)",
    );
    expect(zh("他说：“LeBron James is the GOAT.” 随后 LeBron James 离场")).toBe(
      "他说：“LeBron James is the GOAT.” 随后勒布朗·詹姆斯离场",
    );
    expect(zh('原话是 "the Knicks had to accept this deal"，Knicks 接受了')).toBe(
      '原话是 "the Knicks had to accept this deal"，尼克斯接受了',
    );
    expect(zh("代码 `Knicks` 保留")).toBe("代码 `Knicks` 保留");
    // The original of a name given in Chinese stays; an aside in Chinese is the text's own.
    expect(zh("勒布朗·詹姆斯（LeBron James）和 Knicks (New York Knicks) 交手")).toBe(
      "勒布朗·詹姆斯（LeBron James）和尼克斯 (New York Knicks) 交手",
    );
    expect(zh("湖人（LeBron James 缺阵）输球")).toBe("湖人（勒布朗·詹姆斯缺阵）输球");
  });

  it("leaves lines without Chinese alone, line by line", () => {
    const prep = "## 采访问题\n1. How did LeBron James look in shootaround?\n   意图：了解 LeBron James 的状态";
    expect(zh(prep)).toBe(
      "## 采访问题\n1. How did LeBron James look in shootaround?\n   意图：了解勒布朗·詹姆斯的状态",
    );
    expect(zh("Stephen A. Smith calls LeBron James the GOAT.")).toBe("Stephen A. Smith calls LeBron James the GOAT.");
  });

  it("is idempotent", () => {
    const once = zh("Stephen A. Smith 称 LeBron James 为“长青史上最佳”", { players: ["1966"] });
    expect(zh(once, { players: ["1966"] })).toBe(once);
  });

  it("keys names by their folded words", () => {
    expect(nameKey(["J.", "J.", "Redick"])).toBe(nameKey(["JJ", "Redick"]));
    expect(nameKey(["Nikola", "Jokić"])).toBe("nikola jokic");
    expect(nameKey(["Stephen", "A.", "Smith"])).toBe("stephen a smith");
  });

  it("lists an item's names for a glossary", () => {
    expect(glossaryOf(names, { players: ["1966", "nobody"], teams: ["18"] })).toEqual([
      { en: "LeBron James", zh: "勒布朗·詹姆斯" },
      { en: "New York Knicks", zh: "纽约尼克斯", enShort: "Knicks", zhShort: "尼克斯" },
    ]);
  });
});

describe("the site's names", () => {
  it("has every player and team the app names in Chinese, and keeps commentators in English", () => {
    const text =
      "Stephen A. Smith 称 LeBron James 为“长青史上最佳”；Brian Windhorst 认为 Knicks 必须接受 Karl-Anthony Towns 的续约，Philadelphia 76ers 和 Sixers 也在看，Steve Kerr 表示支持。";
    expect(siteZhNames(text)).toBe(
      "Stephen A. Smith 称勒布朗·詹姆斯为“长青史上最佳”；Brian Windhorst 认为尼克斯必须接受卡尔-安东尼·唐斯的续约，费城76人和76人也在看，史蒂夫·科尔表示支持。",
    );
    expect(siteZhNames("Michael Jordan 和 Shai Gilgeous-Alexander")).toBe("迈克尔·乔丹和谢伊·吉尔杰斯-亚历山大");
  });
});

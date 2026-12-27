/**
 * Transaction notes as pieces to show: plain text, and players and teams to link. Chinese comes from the
 * parsed sentences; English keeps ESPN's own wording, with the known players linked.
 * Pure, unit tested in tests/unit/transactions.test.ts.
 */
import {
  type Asset,
  type Contract,
  type Kind,
  kindOfSentence,
  parseSentence,
  type Person,
  type Resolvers,
  type Sentence,
  sentences,
} from "./parse";

export type Piece = { text: string } | { player: Person } | { team: { id: string; name: string } };

export interface Names {
  /** A player's Chinese name by ESPN id. */
  playerZh: (id: string) => string | undefined;
  /** An NBA team's short Chinese name by ESPN id. */
  teamZh: (id: string) => string;
}

const POSITIONS_ZH: Record<string, string> = {
  G: "后卫",
  PG: "控卫",
  SG: "分卫",
  F: "前锋",
  SF: "小前锋",
  PF: "大前锋",
  C: "中锋",
  "G-F": "后卫/前锋",
  "F-G": "前锋/后卫",
  "G/F": "后卫/前锋",
  "F/G": "前锋/后卫",
  "F-C": "前锋/中锋",
  "C-F": "中锋/前锋",
  "F/C": "前锋/中锋",
  "C/F": "中锋/前锋",
};

const CONTRACTS_ZH: Record<Contract["type"], string> = {
  standard: "合同",
  twoWay: "双向合同",
  tenDay: "10天短合同",
  restOfSeason: "剩余赛季合同",
  rookie: "新秀合同",
  extension: "续约合同",
  veteranExtension: "老将续约合同",
  rookieExtension: "新秀续约合同",
  multiyear: "多年合同",
  multiyearExtension: "多年续约合同",
  exhibit10: "Exhibit 10合同",
  nba: "标准合同",
};

const NUMBERS_ZH = ["", "一", "两", "三", "四", "五", "六"];

/** "两年顶薪新秀合同续约" */
function contractZh(c: Contract): string {
  return `${c.years ? `${NUMBERS_ZH[c.years]}年` : ""}${c.max ? "顶薪" : ""}${CONTRACTS_ZH[c.type]}`;
}

const text = (t: string): Piece => ({ text: t });

/** "A、B和C" */
function joinZh(items: Piece[][]): Piece[] {
  return items.flatMap((item, i) => [...(i === 0 ? [] : [text(i === items.length - 1 ? "和" : "、")]), ...item]);
}

function personZh(p: Person): Piece[] {
  return [...(p.position ? [text(POSITIONS_ZH[p.position] ?? p.position)] : []), { player: p }];
}

function teamZh(t: { name: string; id?: string }, names: Names): Piece {
  return t.id ? { team: { id: t.id, name: names.teamZh(t.id) } } : text(t.name);
}

function assetZh(a: Asset, resolve: Resolvers, names: Names): Piece[] {
  switch (a.kind) {
    case "person":
      return personZh(a.person);
    case "rights":
      return [{ player: a.person }, text("的选秀权")];
    case "considerations":
      return [text(a.future ? "未来选秀补偿" : "选秀补偿")];
    case "cash":
      return [text("现金补偿")];
    case "pick": {
      if (a.number) return [text(`${a.year}年第${a.number}顺位签`)];
      if (a.count) return [text(`${NUMBERS_ZH[a.count]}个${a.round === 1 ? "首轮" : "次轮"}选秀权`)];
      const via = a.via ? resolve.team(a.via) : undefined;
      return [
        text(
          `${a.year ? `${a.year}年` : ""}${a.future ? "未来" : ""}${a.unprotected ? "无保护" : ""}${a.round === 1 ? "首轮" : a.round === 2 ? "次轮" : ""}选秀权${a.swap ? "互换" : ""}`,
        ),
        ...(a.via ? [text("（来自"), via ? teamZh({ name: a.via, id: via }, names) : text(a.via), text("）")] : []),
      ];
    }
  }
}

const peopleZh = (list: Person[]) => joinZh(list.map(personZh));
const assetsZh = (list: Asset[], resolve: Resolvers, names: Names) =>
  joinZh(list.map((a) => assetZh(a, resolve, names)));

function sentenceZh(s: Sentence, resolve: Resolvers, names: Names): Piece[] {
  switch (s.verb) {
    case "waived":
    case "released":
      return [text("裁掉"), ...peopleZh(s.people)];
    case "claimed":
      return [text("从裁员市场签下"), ...peopleZh(s.people)];
    case "signed":
      return s.deals.flatMap((d, i) => [
        ...(i ? [text("；")] : []),
        ...(d.contract && (d.contract.type !== "standard" || d.contract.years)
          ? [text("与"), ...peopleZh(d.people), text(`签下${contractZh(d.contract)}`)]
          : [text("签下"), ...peopleZh(d.people)]),
      ]);
    case "reSigned":
      return s.deals.flatMap((d, i) => [
        ...(i ? [text("；")] : []),
        text("与"),
        ...peopleZh(d.people),
        // "Re-signed X to a rookie scale extension" is a new deal, not the same one again.
        text(d.contract ? `${/xtension$/.test(d.contract.type) ? "签下" : "续签"}${contractZh(d.contract)}` : "续约"),
      ]);
    case "converted":
      return [text("将"), ...peopleZh(s.people), text(`的合同转为${contractZh(s.contract)}`)];
    case "assigned":
      return [text("将"), ...peopleZh(s.people), text(`下放至发展联盟${s.club ?? ""}`)];
    case "recalled":
      return [text(`从发展联盟${s.club ?? ""}召回`), ...peopleZh(s.people)];
    case "option":
      return [
        text("执行"),
        ...peopleZh(s.people),
        text(`的第${NUMBERS_ZH[s.year] === "两" ? "二" : NUMBERS_ZH[s.year]}年球队选项`),
      ];
    case "coachExtended":
      return [text("与主教练"), { player: s.person }, text("续约")];
    case "acquired":
      return [
        ...(s.from ? [text("从"), teamZh(s.from, names)] : []),
        text("得到"),
        ...assetsZh(s.get, resolve, names),
        ...(s.give ? [text("，送出"), ...assetsZh(s.give, resolve, names)] : []),
        ...(s.multiTeam ? [text("（多队交易）")] : []),
      ];
    case "traded":
      return [
        text("将"),
        ...assetsZh(s.give, resolve, names),
        text("送至"),
        teamZh(s.to, names),
        ...(s.get ? [text("，换来"), ...assetsZh(s.get, resolve, names)] : []),
      ];
    case "hired":
      return [text("聘请"), { player: s.person }, text("为主教练")];
    case "fired":
      return [text("解雇主教练"), { player: s.person }];
  }
}

/** Everyone a sentence names, for linking them in the English text. */
function peopleIn(s: Sentence): Person[] {
  const ofAssets = (list?: Asset[]) =>
    (list ?? []).flatMap((a) => (a.kind === "person" || a.kind === "rights" ? [a.person] : []));
  switch (s.verb) {
    case "signed":
    case "reSigned":
      return s.deals.flatMap((d) => d.people);
    case "acquired":
      return [...ofAssets(s.get), ...ofAssets(s.give)];
    case "traded":
      return [...ofAssets(s.give), ...ofAssets(s.get)];
    case "hired":
    case "fired":
    case "coachExtended":
      return [s.person];
    default:
      return s.people;
  }
}

/** ESPN's sentence with the players it names (and we know) as links. */
function linkedEnglish(sentence: string, people: Person[]): Piece[] {
  const known = people.filter((p) => p.id);
  if (!known.length) return [text(sentence)];
  const pattern = new RegExp(`(${known.map((p) => p.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`);
  return sentence
    .split(pattern)
    .filter(Boolean)
    .map((part) => {
      const person = known.find((p) => p.name === part);
      return person ? { player: person } : text(part);
    });
}

export interface RenderedNote {
  pieces: Piece[];
  /** Sentences that stayed in ESPN's English (Chinese only). */
  untranslated: number;
}

/** A whole note in a language: Chinese sentences end in "。", anything unparsed stays in English. */
export function renderNote(note: string, locale: "en" | "zh", resolve: Resolvers, names: Names): RenderedNote {
  let untranslated = 0;
  const pieces = sentences(note).flatMap((raw, i): Piece[] => {
    const parsed = parseSentence(raw, resolve);
    if (locale === "en")
      return [...(i ? [text(" ")] : []), ...linkedEnglish(`${raw}.`, parsed ? peopleIn(parsed) : [])];
    if (!parsed) {
      untranslated++;
      return [...(i ? [text(" ")] : []), text(`${raw}.`)];
    }
    return [...sentenceZh(parsed, resolve, names), text("。")];
  });
  return { pieces, untranslated };
}

/** A position as the site shows it: "后卫" in Chinese, ESPN's "G" in English. */
export function positionLabel(position: string, locale: "en" | "zh"): string {
  return locale === "zh" ? (POSITIONS_ZH[position] ?? position) : position;
}

/** One thing a team gets in a trade: a player (shown with photo) or a pick, cash and the like. */
export type AssetView = { player: Person } | { pieces: Piece[] };

/** "2027 first-round pick (via Orlando)", as ESPN would write it. */
function assetEn(a: Exclude<Asset, { kind: "person" }>): Piece[] {
  switch (a.kind) {
    case "rights":
      return [text("Draft rights to "), { player: a.person }];
    case "considerations":
      return [text(a.future ? "Future draft considerations" : "Draft considerations")];
    case "cash":
      return [text("Cash")];
    case "pick": {
      if (a.number) return [text(`No. ${a.number} pick in the ${a.year} draft`)];
      const round = a.round === 1 ? "first-round" : a.round === 2 ? "second-round" : "";
      if (a.count) return [text(`${a.count} ${round} picks`)];
      const words = [
        a.year,
        a.future && "future",
        a.unprotected && "unprotected",
        round,
        a.swap ? "pick swap" : "pick",
      ];
      const label = words.filter(Boolean).join(" ");
      return [text(`${label[0].toUpperCase()}${label.slice(1)}${a.via ? ` (via ${a.via})` : ""}`)];
    }
  }
}

function assetView(a: Asset, locale: "en" | "zh", resolve: Resolvers, names: Names): AssetView {
  if (a.kind === "person") return { player: a.person };
  return { pieces: locale === "zh" ? assetZh(a, resolve, names) : assetEn(a) };
}

/** A two-team trade from the filing team's side: what it gets, and what the other team gets. */
export interface TradeView {
  other: { id?: string; name: string };
  ours: AssetView[];
  /** Empty when the note doesn't say. */
  theirs: AssetView[];
}

/** A sentence of a note, tagged with its kind; two-team trades also come as both sides. */
export interface Block {
  kind: Kind;
  pieces: Piece[];
  trade?: TradeView;
}

function tradeView(s: Sentence, locale: "en" | "zh", resolve: Resolvers, names: Names): TradeView | undefined {
  const views = (list: Asset[] = []) => list.map((a) => assetView(a, locale, resolve, names));
  const other = (t: { id?: string; name: string }) =>
    t.id && locale === "zh" ? { id: t.id, name: names.teamZh(t.id) } : t;
  if (s.verb === "acquired" && s.from && !s.multiTeam)
    return { other: other(s.from), ours: views(s.get), theirs: views(s.give) };
  if (s.verb === "traded") return { other: other(s.to), ours: views(s.get), theirs: views(s.give) };
  return undefined;
}

/**
 * A note as blocks, one a sentence: Chinese sentences (or ESPN's English where they don't parse), each with
 * its kind, and two-team trades with both sides laid out.
 */
export function noteBlocks(note: string, locale: "en" | "zh", resolve: Resolvers, names: Names): Block[] {
  return sentences(note).map((raw) => {
    const parsed = parseSentence(raw, resolve);
    const pieces =
      locale === "en" || !parsed
        ? linkedEnglish(`${raw}.`, parsed ? peopleIn(parsed) : [])
        : [...sentenceZh(parsed, resolve, names), text("。")];
    return { kind: kindOfSentence(raw), pieces, trade: parsed && tradeView(parsed, locale, resolve, names) };
  });
}

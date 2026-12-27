/**
 * Chinese names as mainland (zh-cn) readers of Chinese Wikipedia see them.
 *
 * Wikipedia converts article text per reader: the article's conversion groups (e.g. Module:CGroup/NBA
 * turns 安戴托昆波 into 阿德托昆博) and local rules first, then plain Traditional-to-Simplified
 * characters (OpenCC). Its API is heavily rate limited, so this reads cached raw wikitext and applies
 * the same rules itself.
 */
import * as OpenCC from "opencc-js";

export const toSimplified = OpenCC.Converter({ from: "t", to: "cn" });

/**
 * Parses a MediaWiki conversion rule into [from, to] pairs targeting zh-cn.
 * "zh-cn:库里;zh-tw:柯瑞;" maps every variant to the zh-cn one; "A=>zh-cn:B;" maps A to B only.
 */
function parseRule(rule) {
  const pairs = [];
  const variants = {};
  for (const part of rule.split(";")) {
    const oneWay = /^\s*(.+?)\s*=>\s*([a-z-]+)\s*:\s*(.+?)\s*$/.exec(part);
    if (oneWay) {
      if (["zh-cn", "zh-hans"].includes(oneWay[2])) pairs.push([oneWay[1], oneWay[3]]);
      continue;
    }
    const both = /^\s*([a-z-]+)\s*:\s*(.+?)\s*$/.exec(part);
    if (both) variants[both[1]] = both[2];
  }
  const target = variants["zh-cn"] ?? variants["zh-hans"] ?? variants.zh;
  if (target) for (const value of Object.values(variants)) pairs.push([value, target]);
  return pairs;
}

/** Applies phrase rules (longest match first, in Traditional or Simplified form), then OpenCC for the rest. */
function convert(text, rules) {
  const table = new Map();
  for (const [from, to] of rules) {
    if (!from) continue;
    table.set(from, to);
    table.set(toSimplified(from), to);
  }
  const keys = [...table.keys()].sort((a, b) => b.length - a.length);
  let out = "";
  let plain = "";
  for (let i = 0; i < text.length;) {
    const key = keys.find((k) => text.startsWith(k, i));
    if (key) {
      out += toSimplified(plain) + table.get(key);
      plain = "";
      i += key.length;
    } else {
      plain += text[i++];
    }
  }
  return out + toSimplified(plain);
}

/**
 * Drops disambiguation like "（篮球运动员）" and unifies the name separator dot. Some rule outputs are
 * written with Traditional characters, so the result gets a final Simplified pass.
 */
function tidy(name) {
  return toSimplified(name)
    .replace(/\s*[（(][^）)]*[）)]\s*$/, "")
    .replace(/[•‧・]/g, "·")
    .replace(/([A-Z])\.\s*/g, "$1·") // initials: "J.B.比克斯塔夫" -> "J·B·比克斯塔夫"
    .replace(/\s*·[\s·]*/g, "·")
    .trim();
}

/**
 * Returns name converters reading Chinese Wikipedia through `rawPage` (see wikiReader in sources.mjs):
 * - `fromArticle(title)`: the zh-cn title of a Chinese Wikipedia article.
 * - `fromLabel(label)`: a Wikidata Chinese label, converted with the NBA group's rules.
 */
export function zhNamer(rawPage) {
  const groupCache = new Map();

  /** Rules from Module:CGroup/<name>, e.g. the NBA group shared by player and coach articles. */
  async function groupRules(name) {
    if (!groupCache.has(name)) {
      const lua = await rawPage(`Module:CGroup/${name}`);
      const rules = [...lua.matchAll(/Item\(\s*'[^']*'\s*,\s*'([^']*)'\s*\)/g)].flatMap((m) => parseRule(m[1]));
      groupCache.set(name, rules);
    }
    return groupCache.get(name);
  }

  /** Conversion rules declared by an article: {{noteTA}} groups (G1=NBA), numbered rules, title rule, -{H|}- rules. */
  async function articleRules(wikitext) {
    const rules = [];
    let titleRule;
    const noteTA = /\{\{\s*noteTA\s*\|([\s\S]*?)\}\}/i.exec(wikitext);
    if (noteTA) {
      for (const param of noteTA[1].split("|")) {
        const [key, ...rest] = param.split("=");
        const value = rest.join("=").trim();
        if (!value) continue;
        if (/^G\d+$/i.test(key.trim())) rules.push(...(await groupRules(value)));
        else if (key.trim() === "T") titleRule = parseRule(value)[0]?.[1];
        else if (/^\d+$/.test(key.trim())) rules.push(...parseRule(value));
      }
    }
    for (const m of wikitext.matchAll(/-\{H\|([^}]*)\}-/g)) rules.push(...parseRule(m[1]));
    return { rules, titleRule };
  }

  return {
    async fromArticle(title) {
      const { rules, titleRule } = await articleRules(await rawPage(title));
      return tidy(titleRule ?? convert(title, [...rules, ...(await groupRules("NBA"))]));
    },
    async fromLabel(label) {
      return tidy(convert(label, await groupRules("NBA")));
    },
  };
}

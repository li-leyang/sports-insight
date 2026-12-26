#!/usr/bin/env node
/**
 * Builds data/players-zh.json: a Simplified Chinese name for every rostered NBA player.
 *
 * Sources, best first:
 *   1. wiki     - the player's Chinese Wikipedia article title, as mainland (zh-cn) readers see it.
 *   2. wikidata - the player's Chinese label on Wikidata, converted the same way.
 *   3. ai       - data/players-zh-ai.json, curated AI translations in the Xinhua transliteration style.
 * Players are matched by ESPN id through Wikidata property P3685, so accents and name changes don't matter.
 *
 * "As mainland readers see it" means Wikipedia's own conversion: the article's conversion groups
 * (e.g. Module:CGroup/NBA turns 安戴托昆波 into 阿德托昆博) and local rules first, then plain
 * Traditional-to-Simplified characters (OpenCC). Wikipedia's API is heavily rate limited, so this
 * reads cached raw wikitext (`action=raw`) and applies the rules itself; pages are cached in .cache/.
 *
 * Run at the start of a season and after trades or signings: `npm run sync:names`.
 * It lists players with no name from any source; translate them in data/players-zh-ai.json and run it again.
 */
import { readFile } from "node:fs/promises";
import * as OpenCC from "opencc-js";
import { rosterPlayers, wikidataByEspnId, wikiReader, writeData } from "./lib/sources.mjs";

const OUT = new URL("../data/players-zh.json", import.meta.url);
const AI = new URL("../data/players-zh-ai.json", import.meta.url);
const USER_AGENT = "sports-insight-name-sync/1.0";
const rawPage = wikiReader({
  lang: "zh",
  dir: "zhwiki",
  maxAgeMs: 7 * 24 * 60 * 60 * 1000,
  pauseMs: 500,
  userAgent: USER_AGENT,
});

const toSimplified = OpenCC.Converter({ from: "t", to: "cn" });

/** zhwiki article title and Chinese label for each ESPN id. */
async function wikidata(ids) {
  const bindings = await wikidataByEspnId(ids, {
    userAgent: USER_AGENT,
    select: "?title ?cn ?hans ?zh",
    where: `OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://zh.wikipedia.org/>; schema:name ?title }
    OPTIONAL { ?item rdfs:label ?cn FILTER(LANG(?cn) = "zh-cn") }
    OPTIONAL { ?item rdfs:label ?hans FILTER(LANG(?hans) = "zh-hans") }
    OPTIONAL { ?item rdfs:label ?zh FILTER(LANG(?zh) = "zh") }`,
  });
  const byId = new Map();
  for (const b of bindings) {
    const prev = byId.get(b.espn.value) ?? {};
    byId.set(b.espn.value, {
      title: prev.title ?? b.title?.value,
      label: prev.label ?? b.cn?.value ?? b.hans?.value ?? b.zh?.value,
    });
  }
  return byId;
}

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

const groupCache = new Map();

/** Rules from Module:CGroup/<name>, e.g. the NBA group shared by all player articles. */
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
    .trim();
}

const players = await rosterPlayers(USER_AGENT);
const ids = [...players.keys()].sort((a, b) => Number(a) - Number(b));
console.log(`${ids.length} rostered players`);
const found = await wikidata(ids);
const ai = JSON.parse(await readFile(AI, "utf8").catch(() => "{}"));
const nbaRules = await groupRules("NBA");

const out = {};
const missing = [];
for (const id of ids) {
  const en = players.get(id);
  const wd = found.get(id);
  let entry;
  if (wd?.title) {
    const { rules, titleRule } = await articleRules(await rawPage(wd.title));
    entry = { zh: tidy(titleRule ?? convert(wd.title, [...rules, ...nbaRules])), source: "wiki" };
  } else if (wd?.label) {
    entry = { zh: tidy(convert(wd.label, nbaRules)), source: "wikidata" };
  } else if (ai[id]) {
    entry = { zh: ai[id], source: "ai" };
  }
  if (entry?.zh) out[id] = { en, ...entry };
  else missing.push(`${id}\t${en}`);
  process.stdout.write(".");
}

const counts = Object.values(out).reduce((acc, p) => ({ ...acc, [p.source]: (acc[p.source] ?? 0) + 1 }), {});
await writeData(
  OUT,
  "Generated by `npm run sync:names` (scripts/sync-player-names.mjs). Do not edit; add AI translations to players-zh-ai.json.",
  "players",
  out,
);
console.log("\nnames by source:", counts);
if (missing.length) {
  console.log(`\n${missing.length} players without a Chinese name (add them to data/players-zh-ai.json):`);
  console.log(missing.join("\n"));
}

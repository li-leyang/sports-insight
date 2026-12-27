#!/usr/bin/env node
/**
 * Builds data/team-coaches.json: every team's head coach and assistant coaches, with Chinese names.
 *
 * Staff lists come from the footer of each team's roster template on English Wikipedia
 * ("Template:Golden State Warriors roster"), which lists the head coach and every assistant, with roles
 * like "(associate HC)" or "(interim)". ESPN only knows the head coach, so the app shows ESPN's head
 * coach live and takes the assistants from here; this script warns when the two disagree.
 *
 * Chinese names, best first: the coach's Chinese Wikipedia article title as mainland readers see it,
 * then their Wikidata Chinese label, then data/coaches-zh-ai.json (curated AI translations in the
 * Xinhua transliteration style). Coaches are matched through their English Wikipedia article.
 * Wikidata's labels are sometimes wrong (another coach's name); the same file's `overrides` fix those.
 *
 * Run with `npm run sync:names` at the start of a season and after coaching changes: `npm run sync:coaches`.
 * It lists coaches with no Chinese name from any source; translate them in data/coaches-zh-ai.json and rerun.
 */
import { readFile } from "node:fs/promises";
import { espnTeams, get, wikidataByEnwikiTitle, wikiReader, writeData } from "./lib/sources.mjs";
import { zhNamer } from "./lib/zh-names.mjs";

const OUT = new URL("../data/team-coaches.json", import.meta.url);
const AI = new URL("../data/coaches-zh-ai.json", import.meta.url);
const USER_AGENT = "sports-insight-coach-sync/1.0";
const DAY = 24 * 60 * 60 * 1000;
const enPage = wikiReader({ lang: "en", dir: "enwiki", maxAgeMs: DAY, pauseMs: 300, userAgent: USER_AGENT });
const zhPage = wikiReader({ lang: "zh", dir: "zhwiki", maxAgeMs: 7 * DAY, pauseMs: 500, userAgent: USER_AGENT });
const zh = zhNamer(zhPage);

/** ESPN display names that differ from the Wikipedia team article. */
const WIKI_TEAM = { "LA Clippers": "Los Angeles Clippers" };

/** Role notes after a name, e.g. "(Associate HC)". A note not listed here stops the script, so it gets handled. */
const ROLES = [
  [/^associate (?:HC|head coach)$/i, { role: "associate" }],
  [/^lead assistant$/i, { role: "lead" }],
  [/^interim$/i, { interim: true }],
];

/** "José Alvarado" and "Jose Alvarado" are the same person. */
const plain = (name) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase()
    .trim();

/** One footer bullet: "[[Title|Label]] (role)", "Plain Name", or "{{ill|Name|ja|…}}" (no English article). */
function parseCoach(line) {
  let rest = line.replace(/^\*\s*/, "").trim();
  const note = /\(([^()]*)\)\s*$/.exec(rest);
  let extra = {};
  if (note) {
    const match = ROLES.find(([re]) => re.test(note[1].trim()));
    if (!match) throw new Error(`Unknown coach role "${note[1]}" in: ${line}`);
    extra = match[1];
    rest = rest.slice(0, note.index).trim();
  }
  const link = /^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/.exec(rest);
  if (link) return { name: (link[2] ?? link[1]).trim(), title: link[1].trim(), ...extra };
  const ill = /^\{\{\s*ill\s*\|([^|}]+)/i.exec(rest);
  if (ill) return { name: ill[1].trim(), ...extra };
  if (/[[\]{}|]/.test(rest)) throw new Error(`Can't read coach entry: ${line}`);
  return { name: rest, ...extra };
}

/** The bullets of one `| field =` parameter of {{NBA roster footer}}. */
function footerList(footer, field) {
  const value = new RegExp(`\\|\\s*${field}\\s*=([\\s\\S]*?)(?=\\n\\s*\\||$)`).exec(footer)?.[1] ?? "";
  return value
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("*"))
    .map(parseCoach);
}

async function staff(team) {
  const page = `Template:${WIKI_TEAM[team.displayName] ?? team.displayName} roster`;
  const footer = /\{\{\s*NBA roster footer([\s\S]*?)\n\}\}/i.exec(await enPage(page))?.[1];
  if (!footer) throw new Error(`No {{NBA roster footer}} on ${page}`);
  const [head, ...others] = footerList(footer, "head_coach");
  if (!head || others.length) throw new Error(`Expected one head coach on ${page}`);
  const order = { associate: 0, lead: 1 };
  // Array sort is stable, so coaches with the same rank keep Wikipedia's (alphabetical) order.
  const assistants = footerList(footer, "asst_coach").sort((a, b) => (order[a.role] ?? 2) - (order[b.role] ?? 2));
  return { head, assistants };
}

/** English article title (after redirects) to its zhwiki title and Chinese label. */
async function chineseSources(titles) {
  const query = (list) =>
    wikidataByEnwikiTitle(list, {
      userAgent: USER_AGENT,
      select: "?title ?cn ?hans ?zh",
      where: `OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://zh.wikipedia.org/>; schema:name ?title }
    OPTIONAL { ?item rdfs:label ?cn FILTER(LANG(?cn) = "zh-cn") }
    OPTIONAL { ?item rdfs:label ?hans FILTER(LANG(?hans) = "zh-hans") }
    OPTIONAL { ?item rdfs:label ?zh FILTER(LANG(?zh) = "zh") }`,
    });
  const found = new Map();
  const add = (bindings, alias = new Map()) => {
    for (const b of bindings) {
      const key = alias.get(b.en.value) ?? b.en.value;
      const prev = found.get(key) ?? {};
      found.set(key, {
        title: prev.title ?? b.title?.value,
        label: prev.label ?? b.cn?.value ?? b.hans?.value ?? b.zh?.value,
      });
    }
  };
  add(await query(titles));
  // Links to redirects (e.g. a shortened name) have no Wikidata sitelink; follow them once.
  const alias = new Map();
  for (const title of titles.filter((t) => !found.has(t))) {
    const target = /^#REDIRECT\s*\[\[([^\]|#]+)/i.exec(await enPage(title, false))?.[1]?.trim();
    if (target) alias.set(target, title);
  }
  if (alias.size) add(await query([...alias.keys()]), alias);
  return found;
}

const teams = await espnTeams(USER_AGENT);
const rosters = new Map(
  await Promise.all(
    teams.map(async (t) => {
      const res = await get(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/${t.id}/roster`, {
        userAgent: USER_AGENT,
      });
      return [t.id, (await res.json()).coach?.[0]];
    }),
  ),
);
const byTeam = new Map();
for (const t of teams) byTeam.set(t.id, await staff(t));

const people = [...byTeam.values()].flatMap((s) => [s.head, ...s.assistants]);
const titles = [...new Set(people.flatMap((p) => p.title ?? []))];
const sources = await chineseSources(titles);
const { names: ai, overrides } = JSON.parse(await readFile(AI, "utf8"));

const missing = new Set();
const counts = {};
async function withChinese({ title, ...person }) {
  const found = title && sources.get(title);
  let entry;
  if (overrides[person.name]) entry = { zh: overrides[person.name], source: "override" };
  else if (found?.title) entry = { zh: await zh.fromArticle(found.title), source: "wiki" };
  else if (found?.label) entry = { zh: await zh.fromLabel(found.label), source: "wikidata" };
  else if (ai[person.name]) entry = { zh: ai[person.name], source: "ai" };
  if (!entry) missing.add(person.name);
  else counts[entry.source] = (counts[entry.source] ?? 0) + 1;
  return { ...person, ...entry };
}

const out = {};
const warnings = [];
for (const t of [...teams].sort((a, b) => Number(a.id) - Number(b.id))) {
  const { head, assistants } = byTeam.get(t.id);
  const espn = rosters.get(t.id);
  const espnName = espn && `${espn.firstName} ${espn.lastName}`;
  if (!espnName || plain(espnName) !== plain(head.name))
    warnings.push(`${t.displayName}: ESPN says ${espnName ?? "no head coach"}, Wikipedia says ${head.name}`);
  out[t.id] = {
    team: t.displayName,
    headCoach: await withChinese(head),
    assistants: await Promise.all(assistants.map(withChinese)),
  };
}

if (out[9]?.headCoach.name !== "Steve Kerr") throw new Error("Sanity check failed: Steve Kerr coaches Golden State");
await writeData(
  OUT,
  "Generated by `npm run sync:coaches` (scripts/sync-team-coaches.mjs). Do not edit; add AI translations to coaches-zh-ai.json.",
  "teams",
  out,
);
console.log(`${people.length} coaches; Chinese names by source:`, counts);
if (warnings.length) console.log(`\nHead coach differs between ESPN and Wikipedia:\n${warnings.join("\n")}`);
if (missing.size) {
  console.log(`\n${missing.size} coaches without a Chinese name (add them to data/coaches-zh-ai.json):`);
  console.log([...missing].join("\n"));
}

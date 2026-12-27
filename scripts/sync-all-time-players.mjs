#!/usr/bin/env node
/**
 * Builds the list of everyone who has played in the NBA, for search and for former players' pages.
 *
 * - data/players-all-time.json: every player with an ESPN id on Wikidata (property P3685), most famous
 *   first. Fame is the number of Wikipedia language editions with an article about the player, which puts
 *   Michael Jordan, Kobe Bryant and LeBron James on top. Each player has English and Simplified Chinese
 *   names (from Chinese Wikipedia, as mainland readers see them), NBA years and position.
 * - data/players-former-wiki.json: for notable former players, their English Wikipedia infobox: draft,
 *   teams and career totals. ESPN often lacks the draft for them and has no stats before about 1980.
 *
 * Pages are cached in .cache/, so reruns are quick. Run it at the start of a season: `npm run sync:all-time`.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { get, sleep, wikiReader, writeData } from "./lib/sources.mjs";
import { parseInfobox } from "./lib/infobox.mjs";
import { zhNamer } from "./lib/zh-names.mjs";

const USER_AGENT = "sports-insight-player-sync/1.0";
const OUT = new URL("../data/players-all-time.json", import.meta.url);
const OUT_WIKI = new URL("../data/players-former-wiki.json", import.meta.url);
const ESPN_CACHE = new URL("../.cache/espn-athletes/", import.meta.url);
const ATHLETE = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes";
const MONTH = 30 * 24 * 60 * 60 * 1000;
/** Former players with at least this many Wikipedia editions get their infobox read (about 2,900). */
const NOTABLE_SITELINKS = 10;

const zhPage = wikiReader({ lang: "zh", dir: "zhwiki", maxAgeMs: MONTH, pauseMs: 400, userAgent: USER_AGENT });
const enPage = wikiReader({ lang: "en", dir: "enwiki", maxAgeMs: MONTH, pauseMs: 400, userAgent: USER_AGENT });
const zh = zhNamer(zhPage);

/** Every Wikidata item with an ESPN NBA id: fame, article titles, Chinese labels and career years. */
async function wikidataPlayers() {
  const query = `SELECT ?espn ?links ?label ?en ?zht ?cn ?hans ?zhl ?start ?end WHERE {
    ?item wdt:P3685 ?espn; wikibase:sitelinks ?links .
    OPTIONAL { ?item rdfs:label ?label FILTER(LANG(?label) = "en") }
    OPTIONAL { ?a schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?en }
    OPTIONAL { ?z schema:about ?item; schema:isPartOf <https://zh.wikipedia.org/>; schema:name ?zht }
    OPTIONAL { ?item rdfs:label ?cn FILTER(LANG(?cn) = "zh-cn") }
    OPTIONAL { ?item rdfs:label ?hans FILTER(LANG(?hans) = "zh-hans") }
    OPTIONAL { ?item rdfs:label ?zhl FILTER(LANG(?zhl) = "zh") }
    OPTIONAL { ?item wdt:P2031 ?start }
    OPTIONAL { ?item wdt:P2032 ?end }
  }`;
  const res = await get("https://query.wikidata.org/sparql", {
    userAgent: USER_AGENT,
    method: "POST",
    body: new URLSearchParams({ query }),
    headers: { accept: "application/sparql-results+json", "content-type": "application/x-www-form-urlencoded" },
  });
  const byId = new Map();
  const yearOf = (b) => (b ? Number(b.value.slice(0, 4)) : undefined);
  for (const b of (await res.json()).results.bindings) {
    const id = b.espn.value;
    if (!/^\d+$/.test(id)) continue;
    const prev = byId.get(id) ?? {};
    byId.set(id, {
      links: Math.max(prev.links ?? 0, Number(b.links.value)),
      label: prev.label ?? b.label?.value,
      en: prev.en ?? b.en?.value,
      zhTitle: prev.zhTitle ?? b.zht?.value,
      zhLabel: prev.zhLabel ?? b.cn?.value ?? b.hans?.value ?? b.zhl?.value,
      start: Math.min(prev.start ?? Infinity, yearOf(b.start) ?? Infinity),
      end: Math.max(prev.end ?? -Infinity, yearOf(b.end) ?? -Infinity),
    });
  }
  return byId;
}

/** ESPN's bio for a player (name, position, debut, headshot, active), cached on disk. */
async function espnAthlete(id) {
  const file = new URL(`${id}.json`, ESPN_CACHE);
  const cached = await readFile(file, "utf8").catch(() => undefined);
  if (cached) return JSON.parse(cached);
  const res = await get(`${ATHLETE}/${id}`, { userAgent: USER_AGENT }).catch(() => undefined);
  const a = res ? (await res.json()).athlete : undefined;
  const bio = a
    ? {
        name: a.displayName,
        position: a.position?.abbreviation,
        debut: a.debutYear,
        headshot: Boolean(a.headshot?.href),
        active: Boolean(a.active),
      }
    : null;
  await mkdir(ESPN_CACHE, { recursive: true });
  await writeFile(file, JSON.stringify(bio));
  await sleep(100);
  return bio;
}

/** Runs `fn` over `items`, `limit` at a time, printing progress. */
async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
        if (i % 250 === 0) process.stdout.write(` ${i}`);
      }
    }),
  );
  process.stdout.write("\n");
  return out;
}

const wd = await wikidataPlayers();
const ids = [...wd.keys()].sort((a, b) => wd.get(b).links - wd.get(a).links || Number(a) - Number(b));
console.log(`${ids.length} players with an ESPN id on Wikidata`);

console.log("ESPN bios:");
const bios = await pool(ids, 6, espnAthlete);

console.log("Chinese names and infoboxes:");
const players = [];
const wiki = {};
const rows = await pool(
  ids.map((id, i) => [id, bios[i]]),
  1,
  async ([id, bio]) => {
    const w = wd.get(id);
    const en = bio?.name ?? w.label;
    if (!en) return undefined;
    const zhName = w.zhTitle
      ? await zh.fromArticle(w.zhTitle).catch(() => undefined)
      : w.zhLabel
        ? await zh.fromLabel(w.zhLabel).catch(() => undefined)
        : undefined;
    const box = !bio?.active && w.en && w.links >= NOTABLE_SITELINKS ? parseInfobox(await enPage(w.en)) : undefined;
    const from = box?.from ?? bio?.debut ?? (Number.isFinite(w.start) ? w.start : undefined);
    const to = box?.to ?? (Number.isFinite(w.end) ? w.end : undefined);
    return {
      id,
      en,
      zh: zhName,
      fame: w.links,
      from,
      to,
      pos: bio?.position === "NA" ? undefined : bio?.position,
      /* "NA": not available */ photo: bio?.headshot || undefined,
      box,
    };
  },
);
for (const row of rows) {
  if (!row) continue;
  const { box, ...player } = row;
  players.push(player);
  if (box) wiki[row.id] = box;
}

await writeData(
  OUT,
  "Generated by `npm run sync:all-time` (scripts/sync-all-time-players.mjs). Do not edit. Most famous first.",
  "players",
  players,
  0,
);
await writeData(
  OUT_WIKI,
  "Generated by `npm run sync:all-time` (scripts/sync-all-time-players.mjs). Do not edit. English Wikipedia infoboxes.",
  "players",
  wiki,
  0,
);
console.log(
  `${players.length} players, ${players.filter((p) => p.zh).length} with Chinese names, ${Object.keys(wiki).length} infoboxes`,
);

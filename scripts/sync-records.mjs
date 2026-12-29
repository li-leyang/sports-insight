#!/usr/bin/env node
/**
 * Builds data/nba-records.json: the NBA's all-time individual records.
 *
 * - Career leaders (regular season) from English Wikipedia's "List of NBA career ___ leaders" pages:
 *   points, rebounds, assists, steals, blocks, 3-pointers, triple-doubles, turnovers, personal fouls, and
 *   technical fouls (from the "Technical foul" article; regular season and playoffs together).
 * - Double-doubles and flagrant fouls have no such list, so they are added up from ESPN's season stats.
 *   ESPN's counts are complete from the 2000-01 season, so those two boards count from then.
 * - Single-game records from the "List of NBA single-game ___ leaders" pages.
 *
 * Players are matched to ESPN ids through Wikidata, so the app can link them and replace active players'
 * totals with ESPN's live ones. Run it every few weeks during the season: `npm run sync:records`.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { get, noteRead, sleep, wikidataByEnwikiTitle, wikiReader, writeData } from "./lib/sources.mjs";
import { dateCell, numberCell, parseTable, playerCell, tablesOf } from "./lib/wikitable.mjs";
import { plain } from "./lib/infobox.mjs";

const USER_AGENT = "sports-insight-records-sync/1.0";
const OUT = new URL("../data/nba-records.json", import.meta.url);
const ALL_TIME = new URL("../data/players-all-time.json", import.meta.url);
const STATS_CACHE = new URL("../.cache/espn-stats/", import.meta.url);
const ATHLETE = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes";
const WEEK = 7 * 24 * 60 * 60 * 1000;
/** ESPN's double-doubles and flagrant fouls are complete from this season (end year) on. */
const ESPN_COMPLETE_FROM = 2001;
const BOARD_SIZE = 50;
const SINGLE_GAME_SIZE = 25;

const page = wikiReader({ lang: "en", dir: "enwiki", maxAgeMs: WEEK, pauseMs: 1500, userAgent: USER_AGENT });

/** Career boards: key, Wikipedia page, and the column with the total. */
const CAREER = [
  ["points", "List of NBA career scoring leaders", /^Total points/i],
  ["rebounds", "List of NBA career rebounding leaders", /^Total rebounds/i],
  ["assists", "List of NBA career assists leaders", /^Total assists/i],
  ["steals", "List of NBA career steals leaders", /^Total steals/i],
  ["blocks", "List of NBA career blocks leaders", /^Total blocks/i],
  ["threePointers", "List of NBA career 3-point scoring leaders", /^Total 3-point field goals made/i],
  ["tripleDoubles", "List of NBA career triple-double leaders", /^Total triple/i],
  ["turnovers", "List of NBA career turnovers leaders", /^Total turnovers/i],
  ["fouls", "List of NBA career personal fouls leaders", /^Total personal fouls/i],
  ["technicalFouls", "Technical foul", /^Total$/i],
];

/** Single-game boards: key, Wikipedia page, and the column with the number. */
const SINGLE_GAME = [
  ["points", "List of NBA single-game scoring leaders", /^Points$/i],
  ["rebounds", "List of NBA single-game rebounding leaders", /^Rebounds$/i],
  ["assists", "List of NBA single-game assists leaders", /^Assists$/i],
  ["steals", "List of NBA single-game steals leaders", /^Steals$/i],
  ["blocks", "List of NBA single-game blocks leaders", /^Blocks$/i],
  [
    "threePointers",
    "List of NBA single-game 3-point field goal leaders",
    /^(3-point field goals|3PM|Three-point field goals)/i,
  ],
];

const isPlayerHeader = (h) => /^(player|name)$/i.test(h);

/** The page's main table: the first one with a player column and the value column. */
function mainTable(wikitext, valueColumn) {
  for (const table of tablesOf(wikitext).map(parseTable)) {
    const player = table.headers.findIndex(isPlayerHeader);
    const value = table.headers.findIndex((h) => valueColumn.test(h));
    if (player !== -1 && value !== -1) return { ...table, player, value };
  }
  throw new Error(`No record table with columns Player and ${valueColumn}`);
}

/** "As of December 24, 2026" or "accurate as of November 22, 2026" near the top of a page. */
function asOf(wikitext) {
  const m = /as of\s+(?:the\s+)?([A-Z][a-z]+ \d{1,2}, \d{4})/.exec(wikitext);
  const parsed = m && Date.parse(`${m[1]} UTC`);
  return parsed ? new Date(parsed).toISOString().slice(0, 10) : undefined;
}

async function careerBoard([key, title, column]) {
  const text = await page(title);
  const table = mainTable(text, column);
  const games = table.headers.findIndex((h) => /^Games played/i.test(h));
  const leaders = table.rows
    .map((row) => {
      const p = row[table.player] && playerCell(row[table.player]);
      const total = row[table.value] && numberCell(row[table.value]);
      return p && total !== undefined
        ? { ...p, total, games: games === -1 || !row[games] ? undefined : numberCell(row[games]) }
        : undefined;
    })
    .filter(Boolean)
    .slice(0, BOARD_SIZE);
  if (leaders.length < 15) throw new Error(`${title}: only ${leaders.length} leaders read`);
  console.log(`${key}: ${leaders.length} leaders, #1 ${leaders[0].name} ${leaders[0].total}`);
  return [key, { source: title, asOf: asOf(text), leaders }];
}

async function singleGameBoard([key, title, column]) {
  const text = await page(title);
  const table = mainTable(text, column);
  const col = (re) => table.headers.findIndex((h) => re.test(h));
  const [date, team, opponent] = [col(/^Date/i), col(/^Team/i), col(/^Opponent/i)];
  const games = table.rows
    .map((row) => {
      const p = row[table.player] && playerCell(row[table.player]);
      const value = row[table.value] && numberCell(row[table.value]);
      if (!p || value === undefined) return undefined;
      return {
        ...p,
        value,
        date: date === -1 ? undefined : dateCell(row[date]),
        team: team === -1 ? undefined : plain(row[team].content) || undefined,
        opponent: opponent === -1 ? undefined : plain(row[opponent].content) || undefined,
      };
    })
    .filter(Boolean)
    .slice(0, SINGLE_GAME_SIZE);
  if (games.length < 10) throw new Error(`${title}: only ${games.length} games read`);
  console.log(`single-game ${key}: ${games.length}, #1 ${games[0].name} ${games[0].value}`);
  return [key, { source: title, asOf: asOf(text), games }];
}

/** ESPN's season-by-season miscellaneous stats for a player, cached on disk for a week. */
async function espnMisc(id) {
  const file = new URL(`${id}.json`, STATS_CACHE);
  const cached = await readFile(file, "utf8").catch(() => undefined);
  if (cached) {
    const { at, misc } = JSON.parse(cached);
    if (Date.now() - at < WEEK) {
      noteRead(at);
      return misc;
    }
  }
  noteRead();
  const res = await get(`${ATHLETE}/${id}/stats`, { userAgent: USER_AGENT }).catch(() => undefined);
  const category = res && (await res.json()).categories?.find((c) => c.name === "miscellaneous");
  const misc = category
    ? category.statistics.map((s) => ({
        year: s.season.year,
        whole: !s.teamId,
        values: Object.fromEntries(category.names.map((n, i) => [n, Number(s.stats[i]) || 0])),
      }))
    : [];
  await mkdir(STATS_CACHE, { recursive: true });
  await writeFile(file, JSON.stringify({ at: Date.now(), misc }));
  await sleep(80);
  return misc;
}

/** Sum of one ESPN miscellaneous stat over a player's seasons from 2000-01 (one row per season). */
function sinceComplete(misc, name) {
  const years = new Map();
  for (const row of misc) {
    if (row.year < ESPN_COMPLETE_FROM) continue;
    // A season split between teams has a row per team and a combined row; prefer the combined one.
    if (!years.has(row.year) || row.whole) years.set(row.year, row.values[name] ?? 0);
  }
  return [...years.values()].reduce((a, b) => a + b, 0);
}

/** Double-doubles and flagrant fouls since 2000-01, added up from ESPN for every player active since then. */
async function espnBoards(allTime) {
  const recent = allTime.filter((p) => !p.to || p.to >= ESPN_COMPLETE_FROM - 1);
  console.log(
    `ESPN season stats for ${recent.length} players since ${ESPN_COMPLETE_FROM - 1}-${String(ESPN_COMPLETE_FROM).slice(2)}:`,
  );
  const totals = [];
  for (let i = 0; i < recent.length; i += 6) {
    const batch = recent.slice(i, i + 6);
    const miscs = await Promise.all(batch.map((p) => espnMisc(p.id)));
    batch.forEach((p, j) =>
      totals.push({
        espnId: p.id,
        name: p.en,
        doubleDoubles: sinceComplete(miscs[j], "doubleDouble"),
        flagrantFouls: sinceComplete(miscs[j], "flagrantFouls"),
      }),
    );
    if (i % 300 === 0) process.stdout.write(` ${i}`);
  }
  process.stdout.write("\n");
  const board = (key) => ({
    source: "ESPN",
    since: ESPN_COMPLETE_FROM,
    leaders: totals
      .filter((t) => t[key] > 0)
      .sort((a, b) => b[key] - a[key])
      .slice(0, BOARD_SIZE)
      .map((t) => ({ espnId: t.espnId, name: t.name, total: t[key] })),
  });
  return { doubleDoubles: board("doubleDoubles"), flagrantFouls: board("flagrantFouls") };
}

/** ESPN ids for Wikipedia article titles, through Wikidata. */
async function espnIds(titles) {
  const ids = new Map();
  for (let i = 0; i < titles.length; i += 200) {
    const bindings = await wikidataByEnwikiTitle(titles.slice(i, i + 200), {
      userAgent: USER_AGENT,
      select: "?espn",
      where: "?item wdt:P3685 ?espn .",
    });
    for (const b of bindings) ids.set(b.en.value, b.espn.value);
  }
  return ids;
}

const allTime = JSON.parse(await readFile(ALL_TIME, "utf8")).players;
const career = Object.fromEntries(await Promise.all(CAREER.map(careerBoard)));
const singleGame = Object.fromEntries(await Promise.all(SINGLE_GAME.map(singleGameBoard)));

// Link every Wikipedia player to ESPN; the page markers (active, Hall of Fame) stay as a fallback.
const wikiEntries = [
  ...Object.values(career).flatMap((b) => b.leaders),
  ...Object.values(singleGame).flatMap((b) => b.games),
];
const ids = await espnIds([...new Set(wikiEntries.map((e) => e.title))]);
// Players Wikidata can't link by article title are matched by name, when exactly one player has it.
const normalize = (name) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
const byName = new Map();
for (const p of allTime) {
  const key = normalize(p.en);
  byName.set(key, byName.has(key) ? null : p.id);
}
const missing = new Set();
for (const entry of wikiEntries) {
  entry.espnId = ids.get(entry.title) ?? byName.get(normalize(entry.name)) ?? undefined;
  if (!entry.espnId) missing.add(entry.title);
  delete entry.title;
}
Object.assign(career, await espnBoards(allTime));

await writeData(OUT, "Generated by `npm run sync:records` (scripts/sync-records.mjs). Do not edit.", "records", {
  updated: new Date().toISOString().slice(0, 10),
  career,
  singleGame,
});
if (missing.size) console.log(`\nNo ESPN id for ${missing.size} players: ${[...missing].join(", ")}`);

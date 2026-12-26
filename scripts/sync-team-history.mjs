#!/usr/bin/env node
/**
 * Builds data/team-history.json: how far each franchise went in every NBA (and BAA) postseason.
 *
 * Source: the English Wikipedia "List of <team> seasons" page of each franchise. Each season row's playoffs
 * cell reads like "Won First round ... Lost Conference semifinals ...", and the furthest round decides the stage.
 * Relocated franchises keep their history (the 1979 SuperSonics title belongs to the Thunder); ABA and NBL seasons are skipped.
 *
 * Run once a season, after the NBA Finals: `npm run sync:history`.
 * The script checks every season has exactly one champion and one Finals loser and fails loudly otherwise.
 */
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
const WIKI_RAW = "https://en.wikipedia.org/w/index.php";
/** Pages are cached for a day so reruns (e.g. while fixing the parser) don't hit Wikipedia again. */
const CACHE = new URL("../.cache/wikipedia/", import.meta.url);
const CACHE_MS = 24 * 60 * 60 * 1000;
const OUT = new URL("../data/team-history.json", import.meta.url);
const HEADERS = { "user-agent": "sports-insight-history-sync/1.0", accept: "application/json" };

/** ESPN names that differ from Wikipedia page names. */
const PAGE_NAMES = { "LA Clippers": "Los Angeles Clippers" };

/** Franchises that moved over from the NBL: their first BAA/NBA season (end year). Earlier rows are NBL seasons. */
const FIRST_SEASON = { DET: 1949, LAL: 1949, SAC: 1949, ATL: 1950, PHI: 1950 };

/** Finals participants that no longer exist, so no current franchise has them. */
const DEFUNCT_FINALS = {
  1947: { finals: "Chicago Stags" },
  1948: { champion: "Baltimore Bullets (1944-1954)" },
  1949: { finals: "Washington Capitols" },
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function get(url, as = "json") {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: HEADERS });
    if (res.ok) return as === "json" ? res.json() : res.text();
    if (attempt >= 6 || (res.status !== 429 && res.status < 500)) throw new Error(`${res.status} ${url}`);
    const retryAfter = Number(res.headers.get("retry-after"));
    await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 5000 * attempt);
  }
}

async function wikitext(page) {
  const file = new URL(`${encodeURIComponent(page)}.wiki`, CACHE);
  const cached = await readFile(file, "utf8").catch(() => undefined);
  const { mtimeMs = 0 } = cached ? await stat(file) : {};
  if (cached && Date.now() - mtimeMs < CACHE_MS) return cached;
  // `action=raw` is served from Wikipedia's page cache and is the lightest way to read wikitext.
  const params = new URLSearchParams({ title: page, action: "raw", redirect: "true" });
  const text = await get(`${WIKI_RAW}?${params}`, "text");
  await mkdir(CACHE, { recursive: true });
  await writeFile(file, text);
  await sleep(1500);
  return text;
}

/** Removes `{{#tag:ref|...}}` footnotes, which can nest templates and mention other seasons. */
function dropFootnotes(text) {
  let out = "";
  for (let i = 0; i < text.length;) {
    if (!text.startsWith("{{#tag:ref", i)) {
      out += text[i++];
      continue;
    }
    let depth = 0;
    do {
      if (text.startsWith("{{", i)) {
        depth++;
        i += 2;
      } else if (text.startsWith("}}", i)) {
        depth--;
        i += 2;
      } else {
        i++;
      }
    } while (depth > 0 && i < text.length);
  }
  return out;
}

/**
 * Season end year of a table row, from its first season marker (`{{nbay|2023}}`, `{{NBA Year|2023}}`,
 * `{{nbats|2023|CHI}}` or a "2023–24 ... season" link), or undefined for other rows and ABA seasons.
 */
function seasonOf(row) {
  const text = dropFootnotes(row);
  // The league is named in the first few cells; skip ABA and NBL (pre-merger leagues) seasons.
  const leading = text
    .split(/\n[|!]|\|\|/)
    .slice(0, 4)
    .join("|");
  if (/\{\{abay\||\b(?:ABA|NBL)\b|American Basketball Association|National Basketball League/.test(leading))
    return undefined;
  const first = /\{\{(?:nbay|NBA Year|nbats)\|(\d{4})|\[\[(\d{4})[–-]\d{2,4} [^|\]]*season/i.exec(text);
  if (!first) return undefined;
  const season = Number(first[1] ?? first[2]) + 1;
  // The BAA, which became the NBA, started in 1946-47. Some NBL rows only show the league in a group header,
  // but their playoff text names NBL rounds.
  return season >= 1947 && !/\bNBL\b/.test(text) ? season : undefined;
}

/** Wikitext to plain lowercase text: drops refs, comments and footnotes, keeps link labels. */
function plain(text) {
  return dropFootnotes(text)
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[\s\S]*?<\/ref>/g, "")
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/'''?/g, "")
    .replace(/<br\s*\/?>/g, " ; ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .toLowerCase();
}

/**
 * Furthest stage reached, from a row's wikitext. Pages write rounds in full ("conference semifinals") or as
 * abbreviations ("ECSF"). Play-in teams that didn't reach the playoffs only show the play-in row color.
 */
function stageOf(row) {
  const text = plain(row);
  const played = /\b(?:won|lost)\b/.test(text);
  if (/\bwon\W+(?:the\s+)?(?:nba\s+|baa\s+)?finals\b/.test(text)) return "champion";
  if (/\blost\W+(?:the\s+)?(?:nba\s+|baa\s+)?finals\b/.test(text)) return "finals";
  if (/\b(?:(?:conference|conf\.|division|div\.)\s+finals|ecf|wcf)\b/.test(text)) return "confFinals";
  if (/\b(?:semifinals|semis|ecsf|wcsf)\b/.test(text)) return "confSemis";
  if (played && /\b(?:first round|quarterfinals|round robin|ecfr|wcfr)\b/.test(text)) return "firstRound";
  if ((played && /\bplay-in\b/.test(text)) || /bgcolor="?#ffccff/i.test(row)) return "playIn";
  return undefined;
}

/** The row's conference (or pre-1971 division): "east", "west", or undefined (e.g. the 1950 Central Division). */
function conferenceOf(row) {
  const m = /\b(eastern|western)\b/.exec(plain(row));
  return m ? (m[1] === "eastern" ? "east" : "west") : undefined;
}

const STAGE_ORDER = ["playIn", "firstRound", "confSemis", "confFinals", "finals", "champion"];

/** Season tables only: the article intro also links seasons in running text. */
function tableRows(text) {
  const tables = text.match(/\n\{\|[\s\S]*?\n\|\}/g) ?? [];
  return tables.flatMap((table) => table.split(/\n\|-/));
}

function parseSeasons(text) {
  const seasons = new Map();
  for (const row of tableRows(text)) {
    const season = seasonOf(row);
    const stage = season && stageOf(row);
    if (!stage) continue;
    // A season split over two rows (e.g. a mid-season relocation) keeps the furthest stage.
    const previous = seasons.get(season);
    if (!previous || STAGE_ORDER.indexOf(stage) > STAGE_ORDER.indexOf(previous.stage))
      seasons.set(season, { stage, conference: conferenceOf(row) });
  }
  return seasons;
}

const teams = (await get(`${ESPN}/teams`)).sports[0].leagues[0].teams.map((t) => t.team);
const history = {};
for (const team of teams) {
  const name = PAGE_NAMES[team.displayName] ?? team.displayName;
  const first = FIRST_SEASON[team.abbreviation] ?? 1947;
  const seasons = new Map(
    [...parseSeasons(await wikitext(`List of ${name} seasons`))].filter(([season]) => season >= first),
  );
  history[team.id] = [...seasons]
    .map(([season, { stage, conference }]) => ({ season, stage, ...(conference && { conference }) }))
    .sort((a, b) => b.season - a.season);
  const titles = history[team.id].filter((s) => s.stage === "champion").map((s) => s.season);
  console.log(
    `${team.abbreviation.padEnd(4)} ${String(seasons.size).padStart(3)} postseasons, titles: ${titles.join(" ")}`,
  );
}

// Self-check: exactly one champion and one Finals loser per season, accounting for defunct teams.
const problems = [];
const lastSeason = Math.max(...Object.values(history).flatMap((s) => s.map((x) => x.season)));
for (let season = 1947; season <= lastSeason; season++) {
  for (const stage of ["champion", "finals"]) {
    const holders = Object.entries(history)
      .filter(([, seasons]) => seasons.some((s) => s.season === season && s.stage === stage))
      .map(([id]) => teams.find((t) => t.id === id).abbreviation);
    const expected = DEFUNCT_FINALS[season]?.[stage] ? 0 : 1;
    // The latest season may still be in progress.
    if (holders.length !== expected && !(season === lastSeason && holders.length === 0))
      problems.push(`${season} ${stage}: ${holders.join(", ") || "none"}`);
  }
}
// Since 1984 (16-team bracket): 8 first-round, 4 semifinal and 2 conference-finals losers each season.
const lastComplete = Object.values(history).some((s) =>
  s.some((x) => x.season === lastSeason && x.stage === "champion"),
)
  ? lastSeason
  : lastSeason - 1;
for (let season = 1984; season <= lastComplete; season++) {
  // Since 2021 the play-in also eliminates 4 teams.
  const expected = { firstRound: 8, confSemis: 4, confFinals: 2, ...(season >= 2021 && { playIn: 4 }) };
  for (const [stage, count] of Object.entries(expected)) {
    const holders = Object.entries(history).filter(([, seasons]) =>
      seasons.some((s) => s.season === season && s.stage === stage),
    );
    if (holders.length !== count)
      problems.push(
        `${season} ${stage}: ${holders.length} (${holders.map(([id]) => teams.find((t) => t.id === id).abbreviation).join(", ")})`,
      );
  }
}
if (problems.length) {
  console.error(`\nInconsistent seasons:\n${problems.join("\n")}`);
  process.exit(1);
}

await writeFile(
  OUT,
  JSON.stringify(
    {
      $comment: "Generated by `npm run sync:history` (scripts/sync-team-history.mjs) from Wikipedia. Do not edit.",
      teams: history,
    },
    null,
    1,
  ) + "\n",
);
console.log("\nWrote data/team-history.json");

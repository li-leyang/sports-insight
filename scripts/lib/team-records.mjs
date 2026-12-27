/**
 * Reads English Wikipedia's "List of NBA regular season team records": each record is a bold title line
 * (`* '''Most assists by a team in a game'''`) followed by one line per holder (`:* 53 by the Milwaukee
 * Bucks vs. the Detroit Pistons on December 26, 1978`). Holder lines are prose, so they are read into
 * parts (value, teams, score, date or season, half or quarter, overtimes) the app can render in any language.
 * Unit tested in tests/unit/team-records-parser.test.ts.
 */
import { plain } from "./infobox.mjs";

/** The 30 current franchises; historical names come from data/historical-teams-zh.json. */
export const CURRENT_TEAMS = [
  "Atlanta Hawks",
  "Boston Celtics",
  "Brooklyn Nets",
  "Charlotte Hornets",
  "Chicago Bulls",
  "Cleveland Cavaliers",
  "Dallas Mavericks",
  "Denver Nuggets",
  "Detroit Pistons",
  "Golden State Warriors",
  "Houston Rockets",
  "Indiana Pacers",
  "Los Angeles Clippers",
  "Los Angeles Lakers",
  "Memphis Grizzlies",
  "Miami Heat",
  "Milwaukee Bucks",
  "Minnesota Timberwolves",
  "New Orleans Pelicans",
  "New York Knicks",
  "Oklahoma City Thunder",
  "Orlando Magic",
  "Philadelphia 76ers",
  "Phoenix Suns",
  "Portland Trail Blazers",
  "Sacramento Kings",
  "San Antonio Spurs",
  "Toronto Raptors",
  "Utah Jazz",
  "Washington Wizards",
];

const titleOf = (line) => /^\*\s*'''(.+?)'''\s*$/.exec(line)?.[1];

/** Every record on the page: plain title to its holder lines (wikitext). The first record of a title wins. */
export function recordsOf(wikitext) {
  const records = new Map();
  let current;
  for (const line of wikitext.split("\n")) {
    const title = titleOf(line);
    if (title) {
      const name = plain(title);
      current = records.has(name) ? undefined : name;
      if (current) records.set(current, []);
    } else if (current && /^:+\*/.test(line)) records.get(current).push(line.replace(/^:+\*\s*/, ""));
    else if (line.trim() && !line.startsWith(":")) current = undefined;
  }
  return records;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const ORDINAL = { 1: 1, 2: 2, 3: 3, 4: 4, first: 1, second: 2, third: 3, fourth: 4 };
const iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/**
 * Wikitext to plain text, with `{{nbay|1983|start}}` as 1983, `{{nbay|1983|end}}` as 1984 and
 * `{{nbay|2015}}` as the season "2015–16".
 */
function text(wikitext) {
  const years = wikitext.replace(/\{\{\s*nbay\s*\|\s*(\d{4})\s*(?:\|\s*(start|end)\s*)?\}\}/gi, (_, y, part) => {
    const year = Number(y);
    if (part === "start") return String(year);
    if (part === "end") return String(year + 1);
    return `${year}–${String(year + 1).slice(-2)}`;
  });
  return plain(years).replace(/\s+/g, " ").trim();
}

/** The teams named in the text, in order: full names first, then the record's city-only aliases. */
function teamsIn(line, names, aliases) {
  const found = [];
  let rest = line;
  for (const name of [...names].sort((a, b) => b.length - a.length)) {
    for (let i = rest.indexOf(name); i !== -1; i = rest.indexOf(name, i + 1)) {
      found.push({ at: i, team: name });
      rest = rest.slice(0, i) + "\u0000".repeat(name.length) + rest.slice(i + name.length);
    }
  }
  for (const [city, team] of Object.entries(aliases)) {
    const re = new RegExp(`\\b${city}\\b`, "g");
    for (const m of rest.matchAll(re)) found.push({ at: m.index, team });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.team);
}

/** "December 13, 1983", "Feb 23, 2021" and "4/6/1997" dates, in order, as YYYY-MM-DD. */
function datesIn(line) {
  const dates = [];
  const re = /\b([A-Z][a-z]{2,8})\.? (\d{1,2}), (\d{4})\b|\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g;
  for (const m of line.matchAll(re)) {
    if (m[1]) {
      const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1;
      if (month) dates.push({ at: m.index, date: iso(m[3], month, m[2]) });
    } else dates.push({ at: m.index, date: iso(m[6], m[4], m[5]) });
  }
  return dates;
}

/**
 * One holder line as parts:
 * `{ value, pct?, teams, score?, date?, dateTo?, season?, seasonTo?, half?, quarter?, overtimes? }`.
 * `value` is the record itself as shown ("73–9", "36", "70.7%", "+12.87"); seasons are end years
 * (2016 for 2015-16). `names` are the franchise names to look for; `aliases` map bare cities to teams.
 * Returns undefined when the line names no team, so the sync can stop and ask for an alias.
 */
export function parseHolder(wikitext, names, aliases = {}) {
  // Only the first sentence is the record; later ones tell its story ("Utah trailed 70–34 ...").
  const line = text(wikitext).split(/(?<=[a-z\d)])(?<!\bvs)\.\s+(?=[A-Z][a-z]+ [a-z])/)[0];
  const head = /^([+-]?\d[\d,]*(?:\.\d+)?%?)(?:\s*[–-]\s*(\d+)\b)?/.exec(line);
  if (!head) return undefined;
  const value = head[2] === undefined ? head[1] : `${head[1]}–${head[2]}`;
  const rest = line.slice(head[0].length);
  const teams = teamsIn(rest, names, aliases);
  if (!teams.length) return undefined;
  const holder = { value, teams };
  const pct = /^\s*\((\.\d{3})\)/.exec(rest)?.[1];
  if (pct) holder.pct = pct;
  const paren = [...rest.matchAll(/\((\d{2,3})\)/g)].map((m) => Number(m[1]));
  const dash = /(?<![\d,.])(\d{2,3})[–-](\d{1,3})(?![\d,])/.exec(rest);
  if (paren.length === 2) holder.score = paren;
  else if (dash) holder.score = [Number(dash[1]), Number(dash[2])];
  const dates = datesIn(rest);
  if (dates[0]) holder.date = dates[0].date;
  if (dates[1]) holder.dateTo = dates[1].date;
  const seasons = [...rest.matchAll(/\b(\d{4})[–-](\d{2}|\d{4})\b/g)].map((m) => Number(m[1]) + 1);
  if (seasons[0] && !holder.date) holder.season = seasons[0];
  if (seasons[1] && !holder.date) holder.seasonTo = seasons[1];
  const half = /\b(1st|2nd|first|second) half\b/i.exec(rest)?.[1];
  if (half) holder.half = ORDINAL[half.toLowerCase()] ?? Number(half[0]);
  const quarter = /\b([1-4])(?:st|nd|rd|th) (?:quarter|qtr)/i.exec(rest)?.[1];
  if (quarter) holder.quarter = Number(quarter);
  const overtimes = /\((\d) ?OT\)|\bin (\d) overtimes\b/i.exec(rest);
  if (overtimes) holder.overtimes = Number(overtimes[1] ?? overtimes[2]);
  return holder;
}

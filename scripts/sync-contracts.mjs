#!/usr/bin/env node
/**
 * Saves every NBA team's contracts for the current season and the ones after it, from Basketball-Reference's
 * team payroll pages (https://www.basketball-reference.com/contracts/BOS.html), to data/contracts.json: each
 * player's salary by season, which later seasons are player, team or mutual options or not fully guaranteed,
 * rookie scale and two-way contracts, and the pay a team still counts for players gone from it (waived, bought
 * out, or a 10-day or two-way contract that ended). Players are
 * matched to ESPN ids by name, on the team's ESPN roster first.
 *
 * The app counts these salaries toward the cap rather than ESPN's list, which counts two-way contracts and
 * sometimes a waived player's old salary on his new team. Run weekly in the season and after trades:
 * `npm run sync:contracts`. Pages are cached in .cache/contracts/ for 12 hours, so reruns are gentle.
 */
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { espnTeams, fetchedAt, get, noteRead, sleep, sparql } from "./lib/sources.mjs";

const USER_AGENT = "sports-insight-contracts-sync/1.0";
const OUT = new URL("../data/contracts.json", import.meta.url);
const CACHE = new URL("../.cache/contracts/", import.meta.url);
const MAX_AGE_MS = 12 * 3_600_000;
/** Basketball-Reference asks for no more than 20 requests a minute. */
const PAUSE_MS = 4_000;
const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";

/** Basketball-Reference's team codes, where they differ from ESPN's abbreviations. */
const BBREF_CODE = {
  BKN: "BRK",
  CHA: "CHO",
  PHX: "PHO",
  GS: "GSW",
  NY: "NYK",
  NO: "NOP",
  SA: "SAS",
  UTAH: "UTA",
  WSH: "WAS",
};

const now = new Date();
const currentEnd = now.getUTCFullYear() + (now.getUTCMonth() >= 6 ? 1 : 0);

async function page(code) {
  const file = new URL(`${code}.html`, CACHE);
  const cachedAt = await stat(file).then(
    (s) => s.mtimeMs,
    () => undefined,
  );
  if (cachedAt !== undefined && Date.now() - cachedAt < MAX_AGE_MS) {
    noteRead(cachedAt);
    return readFile(file, "utf8");
  }
  noteRead();
  const res = await get(`https://www.basketball-reference.com/contracts/${code}.html`, { userAgent: USER_AGENT });
  if (!res) throw new Error(`Basketball-Reference has no contracts page for ${code}`);
  const html = await res.text();
  await mkdir(CACHE, { recursive: true });
  await writeFile(file, html);
  await sleep(PAUSE_MS);
  return html;
}

const decode = (s) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;|&apos;/g, "'")
    .trim();
/** A name for matching: no accents, punctuation, suffixes or case ("Nikola Jokić" and "Nikola Jokic" match). */
const fold = (name) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[.'’]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv)\b/g, "")
    .replace(/[^a-z]+/g, " ")
    .trim();
const dollars = (s) => (s ? Number(s.replace(/[$,]/g, "")) : 0);
const seasonEnd = (label) => Number(label.slice(0, 4)) + 1;

/** The kinds of later season the notes call out ("2027-28 and 2028-29 are team options."). */
const TERMS = [
  [/player option/, "option", "player"],
  [/team option/, "option", "team"],
  [/mutual option/, "option", "mutual"],
  [/partially guaranteed/, "guarantee", "partial"],
  [/(?:not|non)[ -]guaranteed/, "guarantee", "none"],
];
function terms(notes) {
  const bySeason = new Map();
  for (const note of notes)
    for (const clause of note.split(/\.\s*|\/| and (?=\d{4}-\d{2} (?:is|are) )/)) {
      const m = /^((?:\d{4}-\d{2})(?:(?:,|,? and) \d{4}-\d{2})*) (?:is|are) (.+)$/.exec(clause.trim());
      if (!m) continue;
      for (const [pattern, key, value] of TERMS)
        if (pattern.test(m[2]))
          for (const label of m[1].match(/\d{4}-\d{2}/g)) {
            const end = seasonEnd(label);
            bySeason.set(end, { ...bySeason.get(end), [key]: value });
          }
    }
  return bySeason;
}

/** One team's page: each player's salaries (with the option marks) and notes, and the team's total. */
function readTeam(html, code) {
  const start = html.indexOf('id="contracts"');
  if (start < 0) throw new Error(`${code}: no payroll table`);
  const table = html.slice(start, html.indexOf("</table>", start));
  const seasons = [...table.matchAll(/data-stat="y(\d)"[^>]*>(\d{4}-\d{2})</g)].map(([, n, label]) => [
    `y${n}`,
    seasonEnd(label),
  ]);
  if (seasons[0]?.[1] !== currentEnd)
    throw new Error(`${code}: the first season is ${seasons[0]?.[1]}, not ${currentEnd}`);
  const notesStart = html.indexOf('id="payroll-notes"');
  if (notesStart < 0) throw new Error(`${code}: no payroll notes`);
  const notesHtml = html.slice(notesStart, html.indexOf("</table>", notesStart));
  const notes = new Map();
  for (const [, row] of notesHtml.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)) {
    const id = /href='\/players\/\w\/(\w+)\.html'/.exec(row)?.[1];
    if (id)
      notes.set(
        id,
        [...row.matchAll(/<li>(.*?)<\/li>/gs)].map(([, li]) => decode(li)),
      );
  }
  const players = [];
  let total;
  for (const [, row] of table.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)) {
    const cell = (stat) => new RegExp(`<t[dh]([^>]*)data-stat="${stat}"[^>]*>(.*?)</t[dh]>`, "s").exec(row);
    const player = cell("player");
    if (!player) continue;
    const name = decode(player[2]);
    if (name === "Team Totals") {
      total = dollars(decode(cell("y1")?.[2] ?? ""));
      continue;
    }
    const bbref = /\/players\/\w\/(\w+)\.html/.exec(player[2])?.[1];
    if (!bbref) continue; // the header row
    const own = notes.get(bbref) ?? [];
    const later = terms(own);
    const years = seasons.map(([stat, end]) => {
      const c = cell(stat);
      const salary = dollars(decode(c?.[2] ?? ""));
      const marked = /salary-pl/.test(c?.[1] ?? "") ? "player" : /salary-tm/.test(c?.[1] ?? "") ? "team" : undefined;
      const option = later.get(end)?.option ?? marked;
      const guarantee = later.get(end)?.guarantee;
      return { end, salary, ...(option && { option }), ...(guarantee && { guarantee }) };
    });
    players.push({
      bbref,
      name,
      salary: years[0].salary,
      future: years.slice(1).filter((y) => y.salary > 0),
      notes: own,
    });
  }
  if (total === undefined) throw new Error(`${code}: no team total`);
  return { players, total };
}

const teams = await espnTeams(USER_AGENT);
const rosters = new Map(
  await Promise.all(
    teams.map(async (t) => [
      t.id,
      (await (await get(`${ESPN}/teams/${t.id}/roster`, { userAgent: USER_AGENT })).json()).athletes,
    ]),
  ),
);
// Waived players may be on no roster now; ESPN's salary list still names them.
const listed = JSON.parse(
  await readFile(new URL(`../data/salaries/${currentEnd}.json`, import.meta.url), "utf8"),
).players;
const byName = new Map();
for (const [teamId, athletes] of rosters)
  for (const a of athletes)
    byName.set(fold(a.fullName), [...(byName.get(fold(a.fullName)) ?? []), { id: a.id, teamId }]);
for (const p of listed)
  if (!byName.get(fold(p.name))?.some((m) => m.id === p.id))
    byName.set(fold(p.name), [...(byName.get(fold(p.name)) ?? []), { id: p.id, teamId: p.team }]);

const rows = [];
const totals = {};
for (const team of teams.sort((a, b) => a.abbreviation.localeCompare(b.abbreviation))) {
  const code = BBREF_CODE[team.abbreviation] ?? team.abbreviation;
  const { players, total } = readTeam(await page(code), code);
  totals[team.id] = total;
  for (const p of players) {
    const candidates = byName.get(fold(p.name)) ?? [];
    // The one on this team's roster, else the only player by that name.
    const match = candidates.find((c) => c.teamId === team.id) ?? (candidates.length === 1 ? candidates[0] : undefined);
    rows.push({ team, p, match });
  }
}

// Names ESPN spells differently ("Ron Holland" is "Ronald Holland II"): Wikidata links Basketball-Reference
// ids (P2685, written "h/hollaro01") to ESPN ids (P3685).
const unknown = rows.filter((r) => !r.match).map((r) => r.p.bbref);
const linked = new Map(
  (
    await sparql(
      `SELECT ?bbref ?espn WHERE { VALUES ?bbref { ${unknown.map((id) => `"${id[0]}/${id}"`).join(" ")} } ?item wdt:P2685 ?bbref; wdt:P3685 ?espn . }`,
      USER_AGENT,
    )
  ).map((b) => [b.bbref.value.split("/")[1], b.espn.value]),
);
const teamOf = new Map([...rosters].flatMap(([teamId, athletes]) => athletes.map((a) => [a.id, teamId])));

const out = [];
const unmatched = [];
for (const { team, p, ...row } of rows) {
  const espn = linked.get(p.bbref);
  const match = row.match ?? (espn && { id: espn, teamId: teamOf.get(espn) });
  // Gone from the team, but its pay still counts there: waived (dead money), bought out, or a contract ended.
  const former = p.notes.some((n) => /\bWaived\b|buyout|stretch|\bEnded\b/i.test(n)) && match?.teamId !== team.id;
  // The notes keep a rookie scale signing after an extension replaces it. An extension signed since July 1
  // starts next season, so this season is still on the rookie scale; it no longer ends in restricted free agency.
  const signed = (pattern) =>
    p.notes.flatMap((n) => (pattern.test(n) ? [Date.parse(/[A-Z][a-z]+ \d{1,2}, \d{4}/.exec(n)?.[0] ?? "")] : []));
  const rookie = Math.max(...signed(/rookie scale contract(?! extension)/i));
  const extension = Math.max(...signed(/extension/i));
  const extended = extension > rookie;
  const rookieScale = rookie > -Infinity && (!extended || extension >= Date.UTC(currentEnd - 1, 6, 1));
  const twoWay = p.salary === 0 && p.notes.some((n) => /two-way/i.test(n));
  if (!match) unmatched.push(`${team.abbreviation} ${p.name}${p.salary ? ` $${p.salary}` : ""}`);
  out.push({
    ...(match && { id: match.id }),
    name: p.name,
    team: team.id,
    salary: p.salary,
    ...(p.future.length && { future: p.future }),
    ...(rookieScale && { rookieScale }),
    ...(rookieScale && extended && { extended }),
    ...(twoWay && { twoWay }),
    ...(former && { former }),
  });
}
if (out.filter((p) => p.id).length < 400) throw new Error(`Only ${out.filter((p) => p.id).length} players matched`);

const comment = `Generated by npm run sync:contracts from https://www.basketball-reference.com/contracts/ on ${now.toISOString().slice(0, 10)}. Do not edit by hand.`;
const lines = out.map((p) => `    ${JSON.stringify(p)}`).join(",\n");
await writeFile(
  OUT,
  `{\n  "$comment": ${JSON.stringify(comment)},\n  "fetchedAt": "${fetchedAt()}",\n  "season": "${currentEnd - 1}-${String(currentEnd).slice(2)}",\n  "totals": ${JSON.stringify(totals)},\n  "players": [\n${lines}\n  ]\n}\n`,
);
console.log(
  `${out.length} contracts, ${out.filter((p) => p.former).length} former, ${out.filter((p) => p.twoWay).length} two-way`,
);
if (unmatched.length) console.log(`Not matched to an ESPN id (${unmatched.length}): ${unmatched.join("; ")}`);

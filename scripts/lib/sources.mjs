/**
 * Shared helpers for the data sync scripts: polite fetching, cached Wikipedia pages, ESPN rosters,
 * Wikidata lookups by ESPN id or English article title, and writing the generated data files.
 * User agents name the app only, never a person.
 */
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";

const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
const SPARQL = "https://query.wikidata.org/sparql";
const CACHE_ROOT = new URL("../../.cache/", import.meta.url);

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * When the oldest source read this run was fetched (ms). A page served from the disk cache counts at the time
 * it was cached, so `fetchedAt` in a generated file never claims a fresher read than it had.
 */
let oldestRead;
export function noteRead(ms = Date.now()) {
  oldestRead = oldestRead === undefined ? ms : Math.min(oldestRead, ms);
}
/** ISO time of the oldest source read so far (now when nothing was read from a cache). */
export const fetchedAt = () => new Date(oldestRead ?? Date.now()).toISOString();

/**
 * Fetches with backoff on rate limits (honoring Retry-After) and server errors.
 * Returns undefined for 404, so callers can treat missing pages as empty.
 */
export async function get(url, { userAgent, ...init } = {}) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { ...init, headers: { "user-agent": userAgent, ...init.headers } });
    if (res.ok) return res;
    if (res.status === 404) return undefined;
    if (attempt >= 6 || (res.status !== 429 && res.status < 500)) throw new Error(`${res.status} ${url}`);
    const retryAfter = Number(res.headers.get("retry-after"));
    await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 5000 * attempt);
  }
}

/**
 * Returns `rawPage(title)`: a page's wikitext via `action=raw` (the lightest, cache-served way to read it;
 * the API endpoints are heavily rate limited), following one redirect. Pages are cached on disk in
 * `.cache/<dir>/` for `maxAgeMs`, so reruns are fast and gentle on Wikipedia.
 */
export function wikiReader({ lang, dir, maxAgeMs, pauseMs, userAgent }) {
  const cache = new URL(`${dir}/`, CACHE_ROOT);
  async function rawPage(title, follow = true) {
    const file = new URL(`${encodeURIComponent(title.replaceAll("/", "∕"))}.wiki`, cache);
    let text = await readFile(file, "utf8").catch(() => undefined);
    const cachedAt = text === undefined ? undefined : (await stat(file)).mtimeMs;
    const fresh = cachedAt !== undefined && Date.now() - cachedAt < maxAgeMs;
    noteRead(fresh ? cachedAt : Date.now());
    if (!fresh) {
      const params = new URLSearchParams({ title, action: "raw" });
      const res = await get(`https://${lang}.wikipedia.org/w/index.php?${params}`, { userAgent });
      text = res ? await res.text() : "";
      await mkdir(cache, { recursive: true });
      await writeFile(file, text);
      await sleep(pauseMs);
    }
    const redirect = /^#(?:REDIRECT|重定向)\s*\[\[([^\]|#]+)/i.exec(text);
    return redirect && follow ? rawPage(redirect[1].trim(), false) : text;
  }
  return rawPage;
}

/** ESPN team ids and display names. */
export async function espnTeams(userAgent) {
  const res = await get(`${ESPN}/teams`, { userAgent });
  return (await res.json()).sports[0].leagues[0].teams.map((t) => t.team);
}

/** Every rostered player: ESPN id to full name. */
export async function rosterPlayers(userAgent) {
  const teams = await espnTeams(userAgent);
  const rosters = await Promise.all(
    teams.map(async (t) => (await get(`${ESPN}/teams/${t.id}/roster`, { userAgent })).json()),
  );
  return new Map(rosters.flatMap((r) => r.athletes.map((a) => [a.id, a.fullName])));
}

/**
 * Runs a SPARQL query over players matched by ESPN id (Wikidata property P3685).
 * `select` and `where` use `?espn` and `?item`; returns the result bindings.
 */
/** Runs a Wikidata SPARQL query and returns the result bindings. */
export async function sparql(query, userAgent) {
  const res = await get(SPARQL, {
    userAgent,
    method: "POST",
    body: new URLSearchParams({ query }),
    headers: { accept: "application/sparql-results+json", "content-type": "application/x-www-form-urlencoded" },
  });
  return (await res.json()).results.bindings;
}

/**
 * Runs a SPARQL query over items matched by ESPN NBA player id (Wikidata P3685): the ids given, or every
 * player with one when `ids` is undefined. `select` and `where` use `?espn` and `?item`.
 */
export async function wikidataByEspnId(ids, { select, where, userAgent, groupBy }) {
  const values = ids ? `VALUES ?espn { ${ids.map((id) => `"${id}"`).join(" ")} }` : "";
  const query = `SELECT ?espn ${select} WHERE {
    ${values}
    ?item wdt:P3685 ?espn .
    ${where}
  }${groupBy ? ` GROUP BY ${groupBy}` : ""}`;
  return sparql(query, userAgent);
}

/**
 * Writes a generated data file with a "do not edit" note and `fetchedAt`, when its sources were read (ISO), which
 * the app shows as the data's age (src/lib/datasets.ts).
 */
export async function writeData(url, comment, key, value, indent = 2) {
  await writeFile(
    url,
    JSON.stringify({ $comment: comment, fetchedAt: fetchedAt(), [key]: value }, null, indent) + "\n",
  );
}

/**
 * Runs a SPARQL query over items matched by English Wikipedia article title.
 * `select` and `where` use `?en` (the title) and `?item`; returns the result bindings.
 */
export async function wikidataByEnwikiTitle(titles, { select, where, userAgent }) {
  const values = titles.map((t) => `${JSON.stringify(t)}@en`).join(" ");
  const query = `SELECT ?en ${select} WHERE {
    VALUES ?en { ${values} }
    ?enArticle schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?en .
    ${where}
  }`;
  return sparql(query, userAgent);
}

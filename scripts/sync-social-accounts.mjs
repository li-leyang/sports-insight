#!/usr/bin/env node
/**
 * Builds data/social-accounts.json: the official Instagram, X (Twitter) and Weibo accounts of NBA teams and
 * of every player with an ESPN id on Wikidata (P3685), current and former.
 *
 * Accounts come from Wikidata's "Instagram username" (P2003), "X username" (P2002) and "Sina Weibo user ID"
 * (P3579), which hold the subject's own account, not fan pages. Wikidata has almost no Weibo accounts for
 * teams, so those come from the Weibo links on each team's official NBA.com page instead. Douyin has no
 * source at all; the app links to Douyin's search for it. Closed accounts (an end date) and deprecated values are skipped.
 * When a subject has several live accounts, the one Wikidata ranks preferred is used; if none stands out,
 * it is left out rather than guessed. Teams are matched through their English Wikipedia article.
 *
 * Run with the other syncs (weekly), or after new players arrive: `npm run sync:social`.
 * Players with no account on Wikidata simply show no link.
 */
import { espnTeams, get, sleep, wikidataByEnwikiTitle, wikidataByEspnId, writeData } from "./lib/sources.mjs";

const OUT = new URL("../data/social-accounts.json", import.meta.url);
const USER_AGENT = "sports-insight-social-sync/1.0";

/** ESPN display names that differ from the Wikipedia team article. */
const WIKI_TEAM = { "LA Clippers": "Los Angeles Clippers" };

/** The networks: Wikidata property and what a valid username looks like. */
const NETWORKS = [
  { key: "instagram", property: "P2003", handle: /^[A-Za-z0-9._]{1,30}$/ },
  { key: "x", property: "P2002", handle: /^[A-Za-z0-9_]{1,15}$/ },
  // Numeric user IDs, or a custom name; teams are read from NBA.com below.
  { key: "weibo", property: "P3579", handle: /^[A-Za-z0-9_.-]{1,30}$/ },
];

/** Each team's page on NBA.com, by ESPN team id. */
const TEAM_SITE = {
  1: "hawks",
  2: "celtics",
  3: "pelicans",
  4: "bulls",
  5: "cavaliers",
  6: "mavericks",
  7: "nuggets",
  8: "pistons",
  9: "warriors",
  10: "rockets",
  11: "pacers",
  12: "clippers",
  13: "lakers",
  14: "heat",
  15: "bucks",
  16: "timberwolves",
  17: "nets",
  18: "knicks",
  19: "magic",
  20: "sixers",
  21: "suns",
  22: "blazers",
  23: "kings",
  24: "spurs",
  25: "thunder",
  26: "jazz",
  27: "wizards",
  28: "raptors",
  29: "grizzlies",
  30: "hornets",
};

/** Weibo accounts linked from the teams' NBA.com pages: `{ teamId: userIdOrName }`, for the teams that link one. */
async function weiboFromTeamSites() {
  const found = {};
  for (const [id, slug] of Object.entries(TEAM_SITE)) {
    const res = await get(`https://www.nba.com/${slug}/`, { userAgent: USER_AGENT });
    const html = res ? await res.text() : "";
    const accounts = new Map();
    for (const m of html.matchAll(/weibo\.com\/(?:u\/)?([A-Za-z0-9_.-]+)/g)) accounts.set(m[1].toLowerCase(), m[1]);
    if (accounts.size === 1) found[id] = [...accounts.values()][0];
    else if (accounts.size > 1)
      console.log(`  ${slug}: several Weibo links (${[...accounts.values()].join(", ")}), left out`);
    await sleep(500);
  }
  return found;
}

const live = (property) => `?item p:${property} ?st . ?st ps:${property} ?account ; wikibase:rank ?rank .
    FILTER(?rank != wikibase:DeprecatedRank)
    FILTER NOT EXISTS { ?st pq:P582 ?end }`;

/**
 * One username per subject from its live accounts; undefined when there are none or several tie.
 * Usernames ignore case, so "raptors" and "Raptors" are one account; the cased spelling is kept.
 */
function pick(rows) {
  const preferred = rows.filter((r) => r.rank.endsWith("PreferredRank"));
  const distinct = new Map();
  for (const { account } of preferred.length ? preferred : rows) {
    const known = distinct.get(account.toLowerCase());
    if (!known || (known === known.toLowerCase() && account !== account.toLowerCase())) {
      distinct.set(account.toLowerCase(), account);
    }
  }
  return distinct.size === 1 ? [...distinct.values()][0] : undefined;
}

/**
 * Teams whose Wikidata lists two different accounts, one of them a side account (the Warriors' "WarriorsPR").
 * The username must be one of the candidates, so a stale entry stops the script instead of linking nowhere.
 */
const TEAM_CHOICES = { x: { 9: "warriors" } };

/** Result rows grouped by subject, keeping the well-formed usernames; `stats.invalid` counts the rest. */
function collect(bindings, keyOf, valid, stats) {
  const byKey = new Map();
  for (const b of bindings) {
    const row = { account: b.account.value.trim().replace(/^@/, ""), rank: b.rank.value };
    if (!valid.test(row.account)) {
      stats.invalid++;
      continue;
    }
    byKey.set(keyOf(b), [...(byKey.get(keyOf(b)) ?? []), row]);
  }
  return byKey;
}

/** `{ subject: username }`, counting subjects left out for having several live accounts. */
function resolve(byKey, stats) {
  const out = {};
  for (const [key, rows] of byKey) {
    const handle = pick(rows);
    if (handle) out[key] = handle;
    else stats.ambiguous++;
  }
  return out;
}

const teams = await espnTeams(USER_AGENT);
const titles = teams.map((t) => WIKI_TEAM[t.displayName] ?? t.displayName);
const sort = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => Number(a[0]) - Number(b[0])));

const result = {};
for (const { key, property, handle } of NETWORKS) {
  const stats = { invalid: 0, ambiguous: 0 };
  const where = live(property);
  const playerRows = await wikidataByEspnId(undefined, { userAgent: USER_AGENT, select: "?account ?rank", where });
  const players = resolve(
    collect(playerRows, (b) => b.espn.value, handle, stats),
    stats,
  );
  const teamRows = await wikidataByEnwikiTitle(titles, { userAgent: USER_AGENT, select: "?account ?rank", where });
  const byTitle = collect(teamRows, (b) => b.en.value, handle, stats);
  const teamSites = key === "weibo" ? await weiboFromTeamSites() : {};
  const teamAccounts = {};
  const missing = [];
  for (const t of teams) {
    const title = WIKI_TEAM[t.displayName] ?? t.displayName;
    const candidates = byTitle.get(title) ?? [];
    const chosen = TEAM_CHOICES[key]?.[t.id];
    if (chosen && !candidates.some((c) => c.account.toLowerCase() === chosen)) {
      throw new Error(`${t.displayName}: chosen ${key} account "${chosen}" isn't on Wikidata any more`);
    }
    const found = chosen ?? pick(candidates) ?? teamSites[t.id];
    if (found) teamAccounts[t.id] = found;
    else missing.push(t.displayName);
  }
  result[key] = { teams: sort(teamAccounts), players: sort(players) };
  console.log(
    `${key}: ${Object.keys(teamAccounts).length} of ${teams.length} teams and ${Object.keys(players).length} players;`,
    `${stats.invalid} malformed skipped, ${stats.ambiguous} with several live accounts left out`,
  );
  if (missing.length) console.log(`  teams without one: ${missing.join(", ")}`);
}

// Sanity checks on accounts everyone knows.
const expect = (actual, wanted, what) => {
  if (actual?.toLowerCase() !== wanted) throw new Error(`Sanity check failed: ${what} is ${actual}, not ${wanted}`);
};
expect(result.instagram.teams[13], "lakers", "the Lakers' Instagram");
expect(result.instagram.teams[9], "warriors", "the Warriors' Instagram");
expect(result.instagram.players[3975], "stephencurry30", "Stephen Curry's Instagram");
expect(result.x.teams[13], "lakers", "the Lakers' X account");
expect(result.x.players[3975], "stephencurry30", "Stephen Curry's X account");
expect(result.weibo.teams[13], "la_lakers", "the Lakers' Weibo");

await writeData(
  OUT,
  "Generated by `npm run sync:social` (scripts/sync-social-accounts.mjs) from Wikidata. Do not edit by hand.",
  "accounts",
  result,
  0,
);

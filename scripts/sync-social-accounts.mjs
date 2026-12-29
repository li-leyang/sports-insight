#!/usr/bin/env node
/**
 * Builds data/social-accounts.json: the official Instagram and X (Twitter) accounts of every NBA team and
 * of every player with an ESPN id on Wikidata (P3685), current and former.
 *
 * Accounts come from Wikidata's "Instagram username" (P2003) and "X username" (P2002), which hold the
 * subject's own account, not fan pages. Closed accounts (an end date) and deprecated values are skipped.
 * When a subject has several live accounts, the one Wikidata ranks preferred is used; if none stands out,
 * it is left out rather than guessed. Teams are matched through their English Wikipedia article.
 *
 * Run with the other syncs (weekly), or after new players arrive: `npm run sync:social`.
 * Players with no account on Wikidata simply show no link.
 */
import { espnTeams, wikidataByEnwikiTitle, wikidataByEspnId, writeData } from "./lib/sources.mjs";

const OUT = new URL("../data/social-accounts.json", import.meta.url);
const USER_AGENT = "sports-insight-social-sync/1.0";

/** ESPN display names that differ from the Wikipedia team article. */
const WIKI_TEAM = { "LA Clippers": "Los Angeles Clippers" };

/** The networks: Wikidata property and what a valid username looks like. */
const NETWORKS = [
  { key: "instagram", property: "P2003", handle: /^[A-Za-z0-9._]{1,30}$/ },
  { key: "x", property: "P2002", handle: /^[A-Za-z0-9_]{1,15}$/ },
];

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
  const teamAccounts = {};
  const missing = [];
  for (const t of teams) {
    const title = WIKI_TEAM[t.displayName] ?? t.displayName;
    const candidates = byTitle.get(title) ?? [];
    const chosen = TEAM_CHOICES[key]?.[t.id];
    if (chosen && !candidates.some((c) => c.account.toLowerCase() === chosen)) {
      throw new Error(`${t.displayName}: chosen ${key} account "${chosen}" isn't on Wikidata any more`);
    }
    const found = chosen ?? pick(candidates);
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

await writeData(
  OUT,
  "Generated by `npm run sync:social` (scripts/sync-social-accounts.mjs) from Wikidata. Do not edit by hand.",
  "accounts",
  result,
  0,
);

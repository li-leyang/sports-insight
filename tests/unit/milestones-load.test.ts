import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * What a game's milestones ask of ESPN and of the server the first time, nothing cached: both rosters of
 * veterans, each with 19 seasons of game logs (ESPN's answers are real ones, tests/fixtures/espn, a little late
 * each). In January 2027 one cold read had 69 requests in flight to one ESPN host beside everything else the
 * instance served; this keeps it within the adapter's per-host limit, asks for nothing twice, and keeps the
 * memory it needs and what it keeps small.
 */

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("next/server", () => ({ after: () => {} }));
// The all-time lists are the records' (their own reads, tested there): none here.
vi.mock("@/features/records/api", () => ({
  getRecords: async () => ({ career: [], sources: { snapshotFailed: false } }),
}));

const fixture = (name: string) => readFileSync(`tests/fixtures/espn/${name}`, "utf8");
const STATS = fixture("athlete-3202-stats.json");
const LOG = fixture("athlete-3202-gamelog-2012.json");
const SEASON = fixture("season-2027.json");
/** The Lakers' roster, with ids of its own for the other team, so no player is on both. */
function roster(teamId: string) {
  const raw = JSON.parse(fixture("roster-13.json")) as { athletes: { id: string }[] };
  raw.athletes = raw.athletes.map((a) => ({ ...a, id: teamId === "13" ? a.id : `9${a.id}` }));
  return JSON.stringify(raw);
}

/** ESPN, answering each request after `delayMs`, counting what is in flight per host at once. */
function stubEspn(delayMs: number) {
  const inFlight = new Map<string, number>();
  const peak = new Map<string, number>();
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const url = String(input);
    urls.push(url);
    const { host, pathname } = new URL(url);
    inFlight.set(host, (inFlight.get(host) ?? 0) + 1);
    peak.set(host, Math.max(peak.get(host) ?? 0, inFlight.get(host)!));
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    inFlight.set(host, inFlight.get(host)! - 1);
    const team = pathname.match(/\/teams\/(\d+)\/roster$/)?.[1];
    const body = team
      ? roster(team)
      : pathname.endsWith("/stats")
        ? STATS
        : pathname.endsWith("/gamelog")
          ? LOG
          : /\/seasons\/\d+$/.test(pathname)
            ? SEASON
            : undefined;
    return new Response(body ?? "{}", { status: body ? 200 : 404, headers: { "content-type": "application/json" } });
  });
  return { peak, urls };
}

afterEach(() => vi.unstubAllGlobals());

describe("a game's milestones, read cold", () => {
  it("keeps ESPN within the per-host limit, asks for nothing twice, and stays within its memory budget", async () => {
    const espn = stubEspn(5);
    const { ESPN_REQUESTS_PER_HOST } = await import("@/lib/espn/client");
    const { gameMilestones } = await import("@/features/milestones/api");
    const game = {
      id: "401910246",
      date: "2027-01-03T01:00Z",
      away: { team: { id: "13" } },
      home: { team: { id: "4" } },
    } as unknown as Parameters<typeof gameMilestones>[0];
    const before = process.memoryUsage();
    let peakRss = before.rss;
    const sampler = setInterval(() => (peakRss = Math.max(peakRss, process.memoryUsage().rss)), 5);
    const result = await gameMilestones(game, "2027-01-02").finally(() => clearInterval(sampler));

    expect(result.players).toHaveLength(38);
    expect(result.unread).toBe(0);
    // Every player's career, this season's log and each earlier season's: about 760 requests, in bounds.
    expect(espn.urls.length).toBeGreaterThan(38 * 18);
    expect(new Set(espn.urls).size).toBe(espn.urls.length);
    for (const [host, most] of espn.peak) expect(most, host).toBeLessThanOrEqual(ESPN_REQUESTS_PER_HOST);
    expect(Math.max(...espn.peak.values())).toBe(ESPN_REQUESTS_PER_HOST);
    // What it keeps (in the shared cache, and in the page): the players' baselines, not their game logs.
    expect(JSON.stringify(result).length).toBeLessThan(1_000_000);
    // What it needs while it reads: a few dozen responses at a time, not the 2 GB a function has.
    expect((peakRss - before.rss) / 2 ** 20).toBeLessThan(200);
  });
});

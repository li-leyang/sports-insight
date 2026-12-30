import { describe, expect, it, vi } from "vitest";
import {
  type Dispatch,
  type DispatchDeps,
  DISPATCHES,
  isDue,
  lastSlot,
  REPOSITORY,
  runDispatches,
} from "@/features/schedule/dispatch";

const at = (iso: string) => new Date(iso);
const byJob = (job: Dispatch["job"]) => DISPATCHES.find((d) => d.job === job)!;
const takes = byJob("dispatch-takes");
const daily = byJob("dispatch-datasets");
const weekly = byJob("dispatch-weekly");
const TOKEN = "github_pat_not_a_real_token";

describe("lastSlot", () => {
  it("matches the workflows' own schedules", () => {
    // takes.yml "35 * * * *"
    expect(lastSlot(takes, at("2026-12-30T09:35:00Z")).toISOString()).toBe("2026-12-30T09:35:00.000Z");
    expect(lastSlot(takes, at("2026-12-30T09:34:59Z")).toISOString()).toBe("2026-12-30T08:35:00.000Z");
    // datasets.yml "30 10 * * *"
    expect(lastSlot(daily, at("2026-12-30T10:29:00Z")).toISOString()).toBe("2026-12-29T10:30:00.000Z");
    expect(lastSlot(daily, at("2026-12-30T23:00:00Z")).toISOString()).toBe("2026-12-30T10:30:00.000Z");
    // datasets.yml "30 11 * * 1": 2026-12-28 is a Monday.
    expect(lastSlot(weekly, at("2026-12-30T12:00:00Z")).toISOString()).toBe("2026-12-28T11:30:00.000Z");
    expect(lastSlot(weekly, at("2026-12-28T11:29:00Z")).toISOString()).toBe("2026-12-21T11:30:00.000Z");
    expect(lastSlot(weekly, at("2027-01-04T11:30:00Z")).getUTCDay()).toBe(1);
  });
});

describe("isDue", () => {
  it("dispatches on the first tick when it never was", () => {
    expect(isDue(takes, at("2026-12-30T09:10:00Z"), undefined)).toBe(true);
    expect(isDue(weekly, at("2026-12-30T09:10:00Z"), undefined)).toBe(true);
  });

  it("dispatches the takes on the first tick at or after :35, once an hour", () => {
    const last = at("2026-12-30T08:41:00Z");
    expect(isDue(takes, at("2026-12-30T09:34:00Z"), last)).toBe(false);
    expect(isDue(takes, at("2026-12-30T09:35:00Z"), last)).toBe(true);
    expect(isDue(takes, at("2026-12-30T09:52:00Z"), last)).toBe(true);
    expect(isDue(takes, at("2026-12-30T09:52:00Z"), at("2026-12-30T09:36:00Z"))).toBe(false);
  });

  it("dispatches each slot once however early or late the ticks land", () => {
    // A day of ticks every 15 minutes, each anywhere in its quarter hour.
    const sent: Record<string, Date[]> = {};
    const last: Partial<Record<Dispatch["job"], Date>> = {};
    for (let q = 0; q < 8 * 96; q++) {
      const now = new Date(Date.UTC(2026, 11, 28) + q * 15 * 60_000 + ((q * 7919) % 900) * 1000);
      for (const d of DISPATCHES) {
        if (!isDue(d, now, last[d.job])) continue;
        last[d.job] = now;
        (sent[d.job] ??= []).push(now);
      }
    }
    const takesRuns = sent["dispatch-takes"].slice(1);
    // One per hour, between :35 and the end of the hour: the tick in :30-:44 if it lands after :35, else the next.
    expect(takesRuns).toHaveLength(8 * 24);
    for (const t of takesRuns) expect(t.getUTCMinutes()).toBeGreaterThanOrEqual(35);
    expect(new Set(takesRuns.map((t) => lastSlot(takes, t).toISOString())).size).toBe(takesRuns.length);
    const dailyRuns = sent["dispatch-datasets"].slice(1);
    expect(dailyRuns).toHaveLength(8);
    for (const t of dailyRuns) expect(t.getUTCHours() * 60 + t.getUTCMinutes()).toBeGreaterThanOrEqual(10 * 60 + 30);
    for (const t of dailyRuns) expect(t.getUTCHours() * 60 + t.getUTCMinutes()).toBeLessThan(10 * 60 + 45);
    // The first tick (Monday 00:00) makes up the Monday before; then each Monday between 11:30 and 11:45.
    const [first, ...weeklyRuns] = sent["dispatch-weekly"];
    expect(first.toISOString()).toBe("2026-12-28T00:00:00.000Z");
    expect(weeklyRuns.map((t) => t.toISOString().slice(0, 10))).toEqual(["2026-12-28", "2027-01-04"]);
    for (const t of weeklyRuns) expect(t.getUTCHours() * 60 + t.getUTCMinutes()).toBeGreaterThanOrEqual(11 * 60 + 30);
    for (const t of weeklyRuns) expect(t.getUTCHours() * 60 + t.getUTCMinutes()).toBeLessThan(11 * 60 + 45);
  });

  it("makes up a missed slot once, not once per missed slot", () => {
    const last = at("2026-12-30T02:40:00Z");
    expect(isDue(takes, at("2026-12-30T08:50:00Z"), last)).toBe(true);
    expect(isDue(takes, at("2026-12-30T09:05:00Z"), at("2026-12-30T08:50:00Z"))).toBe(false);
  });
});

/** Stand-ins for brief_runs: the lock (with its gap) and the last success, like claim_brief_run. */
function store(last: Partial<Record<Dispatch["job"], Date>> = {}) {
  const claimed = new Set<string>();
  const finished: { job: string; ok: boolean; error?: string }[] = [];
  const deps: Omit<DispatchDeps, "token" | "fetch"> = {
    lastSuccess: async () => last,
    claim: async (job) => {
      if (claimed.has(job)) return false;
      claimed.add(job);
      return true;
    },
    finish: async (job, ok, error) => {
      finished.push({ job, ok, error });
    },
  };
  return { deps, finished };
}

const noContent = async () => new Response(null, { status: 204 });

describe("runDispatches", () => {
  it("does nothing when GITHUB_DISPATCH_TOKEN is not set, and says so", async () => {
    const fetch = vi.fn(noContent);
    const lastSuccess = vi.fn(async () => ({}));
    const { deps } = store();
    const result = await runDispatches({ ...deps, lastSuccess, token: undefined, fetch }, at("2026-12-30T09:40:00Z"));
    expect(result).toEqual({ ok: true, detail: { skipped: "GITHUB_DISPATCH_TOKEN is not set" } });
    expect(fetch).not.toHaveBeenCalled();
    expect(lastSuccess).not.toHaveBeenCalled();
  });

  it("dispatches everything on the first run, with the inputs and the token only in the request", async () => {
    const fetch = vi.fn(noContent);
    const { deps, finished } = store();
    const result = await runDispatches({ ...deps, token: TOKEN, fetch }, at("2026-12-30T09:40:00Z"));
    expect(result.ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(3);
    const calls = fetch.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map(([url]) => url)).toEqual([
      `https://api.github.com/repos/${REPOSITORY}/actions/workflows/takes.yml/dispatches`,
      `https://api.github.com/repos/${REPOSITORY}/actions/workflows/datasets.yml/dispatches`,
      `https://api.github.com/repos/${REPOSITORY}/actions/workflows/datasets.yml/dispatches`,
    ]);
    expect(calls.map(([, init]) => JSON.parse(String(init.body)).inputs)).toEqual([
      {},
      { datasets: "daily" },
      { datasets: "weekly" },
    ]);
    expect(calls[0][1]).toMatchObject({ method: "POST", headers: { authorization: `Bearer ${TOKEN}` } });
    expect(JSON.parse(String(calls[0][1].body)).ref).toBe("main");
    expect(finished).toEqual([
      { job: "dispatch-takes", ok: true, error: undefined },
      { job: "dispatch-datasets", ok: true, error: undefined },
      { job: "dispatch-weekly", ok: true, error: undefined },
    ]);
    expect(JSON.stringify(result)).not.toContain(TOKEN);
  });

  it("dispatches only what is due, and keeps the run's address when GitHub returns it", async () => {
    const run = "https://github.com/li-leyang/sports-insight/actions/runs/1";
    const fetch = vi.fn(async () => Response.json({ workflow_run_id: 1, html_url: run }));
    const { deps } = store({
      "dispatch-takes": at("2026-12-30T08:40:00Z"),
      "dispatch-datasets": at("2026-12-29T10:40:00Z"),
      "dispatch-weekly": at("2026-12-28T11:40:00Z"),
    });
    const result = await runDispatches({ ...deps, token: TOKEN, fetch }, at("2026-12-30T09:37:00Z"));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      ok: true,
      detail: {
        "dispatch-takes": { due: true, ok: true, status: 200, run },
        "dispatch-datasets": { due: false },
        "dispatch-weekly": { due: false },
      },
    });
  });

  it("dispatches a slot once when two ticks land at the same time", async () => {
    const fetch = vi.fn(noContent);
    const { deps } = store({
      "dispatch-datasets": at("2026-12-30T10:31:00Z"),
      "dispatch-weekly": at("2026-12-28T11:31:00Z"),
    });
    const now = at("2026-12-30T09:36:00Z");
    const [a, b] = await Promise.all([
      runDispatches({ ...deps, token: TOKEN, fetch }, now),
      runDispatches({ ...deps, token: TOKEN, fetch }, now),
    ]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect([a.detail["dispatch-takes"], b.detail["dispatch-takes"]]).toContainEqual({
      due: true,
      skipped: "Another tick is dispatching it",
    });
    expect(a.ok && b.ok).toBe(true);
  });

  it("records a refused dispatch without throwing, so the next tick tries again", async () => {
    const fetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ message: "API rate limit exceeded" }), {
          status: 403,
          headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1798624800" },
        }),
    );
    const { deps, finished } = store({
      "dispatch-datasets": at("2026-12-30T10:31:00Z"),
      "dispatch-weekly": at("2026-12-28T11:31:00Z"),
    });
    const result = await runDispatches({ ...deps, token: TOKEN, fetch }, at("2026-12-30T09:36:00Z"));
    expect(result.ok).toBe(false);
    expect(result.detail["dispatch-takes"]).toEqual({
      due: true,
      ok: false,
      status: 403,
      error: "GitHub answered 403: API rate limit exceeded",
      rateLimit: { remaining: "0", reset: "2026-12-30T10:00:00.000Z" },
    });
    expect(finished).toEqual([
      { job: "dispatch-takes", ok: false, error: "GitHub answered 403: API rate limit exceeded" },
    ]);
    // Not a success, so the slot is still due.
    expect(isDue(takes, at("2026-12-30T09:52:00Z"), at("2026-12-30T08:40:00Z"))).toBe(true);
  });

  it("records a bad token or a missing workflow with GitHub's status", async () => {
    const fetch = vi.fn(async () => Response.json({ message: "Bad credentials" }, { status: 401 }));
    const { deps } = store({
      "dispatch-datasets": at("2026-12-30T10:31:00Z"),
      "dispatch-weekly": at("2026-12-28T11:31:00Z"),
    });
    const result = await runDispatches({ ...deps, token: TOKEN, fetch }, at("2026-12-30T09:36:00Z"));
    expect(result.detail["dispatch-takes"]).toEqual({
      due: true,
      ok: false,
      status: 401,
      error: "GitHub answered 401: Bad credentials",
    });
    expect(JSON.stringify(result)).not.toContain(TOKEN);
  });

  it("records GitHub being unreachable without throwing", async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    const { deps, finished } = store({
      "dispatch-datasets": at("2026-12-30T10:31:00Z"),
      "dispatch-weekly": at("2026-12-28T11:31:00Z"),
    });
    const result = await runDispatches({ ...deps, token: TOKEN, fetch }, at("2026-12-30T09:36:00Z"));
    expect(result.ok).toBe(false);
    expect(result.detail["dispatch-takes"]).toEqual({
      due: true,
      ok: false,
      error: "GitHub could not be reached: fetch failed",
    });
    expect(finished).toHaveLength(1);
  });

  it("dispatches nothing when the last dispatches can't be read", async () => {
    const fetch = vi.fn(noContent);
    const { deps } = store();
    const result = await runDispatches(
      {
        ...deps,
        lastSuccess: async () => {
          throw new Error("Supabase is down");
        },
        token: TOKEN,
        fetch,
      },
      at("2026-12-30T09:36:00Z"),
    );
    expect(result).toEqual({
      ok: false,
      detail: { error: "Reading the last dispatches failed: Error: Supabase is down" },
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("goes on when the lock or the record fails", async () => {
    const fetch = vi.fn(noContent);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await runDispatches(
      {
        token: TOKEN,
        fetch,
        lastSuccess: async () => ({}),
        claim: async (job) => {
          if (job === "dispatch-weekly") throw new Error("lock failed");
          return true;
        },
        finish: async () => {
          throw new Error("record failed");
        },
      },
      at("2026-12-30T09:36:00Z"),
    );
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(result.ok).toBe(false);
    expect(result.detail["dispatch-takes"]).toMatchObject({ due: true, ok: true });
    expect(result.detail["dispatch-weekly"]).toEqual({
      due: true,
      ok: false,
      error: "Claiming the dispatch failed: Error: lock failed",
    });
  });
});

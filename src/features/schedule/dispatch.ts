/**
 * Starts the GitHub Actions workflows that run on a schedule (takes.yml, datasets.yml) from the site's own schedule
 * (`tick`, src/features/schedule/tick.ts), through GitHub's workflow_dispatch API. GitHub's own schedules start late
 * or not at all when its runners are busy (the takes' hourly run once went five hours without starting), while the
 * tick comes every 15 minutes. The workflows keep their `schedule:` lines as a backup: each has a concurrency group,
 * and a second run finds nothing left to do (see docs/operations.md, Workflow dispatch).
 *
 * Needs GITHUB_DISPATCH_TOKEN, a fine-grained token for this repository only with "Actions: Read and write"; without
 * it nothing is dispatched and the tick says so. Each workflow's last dispatch is a run in brief_runs
 * (`dispatch-takes` and so on), so a tick that lands early or late, or two at once, never dispatches a slot twice.
 */

/** The repository and branch the workflows run on. */
export const REPOSITORY = "li-leyang/sports-insight";
const REF = "main";
const API_VERSION = "2026-03-10";
const TIMEOUT_MS = 15_000;
/** A plain name: nothing about who runs it. */
const USER_AGENT = "sports-insight-tick/1.0";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface Dispatch {
  /** Its run in brief_runs: the lock and the last dispatch time. */
  job: "dispatch-takes" | "dispatch-datasets" | "dispatch-weekly";
  workflow: string;
  inputs?: Record<string, string>;
  /** Slots are `offsetMs + k * everyMs` after 1970-01-01T00:00Z (a Thursday). */
  everyMs: number;
  offsetMs: number;
}

/** The same times as the workflows' own `schedule:` lines. */
export const DISPATCHES: readonly Dispatch[] = [
  // Hourly at :35, half an hour after the media job has listed the new episodes.
  { job: "dispatch-takes", workflow: "takes.yml", everyMs: HOUR, offsetMs: 35 * 60_000 },
  // Daily at 10:30 UTC, after the night's games.
  {
    job: "dispatch-datasets",
    workflow: "datasets.yml",
    inputs: { datasets: "daily" },
    everyMs: DAY,
    offsetMs: 10.5 * HOUR,
  },
  // Mondays at 11:30 UTC: four days after a Thursday.
  {
    job: "dispatch-weekly",
    workflow: "datasets.yml",
    inputs: { datasets: "weekly" },
    everyMs: 7 * DAY,
    offsetMs: 4 * DAY + 11.5 * HOUR,
  },
];

/** The latest slot of `d` at or before `now`. */
export function lastSlot(d: Pick<Dispatch, "everyMs" | "offsetMs">, now: Date): Date {
  const k = Math.floor((now.getTime() - d.offsetMs) / d.everyMs);
  return new Date(k * d.everyMs + d.offsetMs);
}

/**
 * Whether the tick at `now` dispatches `d`: when it never was (or that is lost), or its last successful dispatch is
 * older than the latest slot. So the first tick at or after each slot dispatches, however early or late the ticks
 * land, and a slot missed (GitHub down, no token yet) is made up once, not once per missed slot.
 */
export function isDue(d: Pick<Dispatch, "everyMs" | "offsetMs">, now: Date, lastSuccess: Date | undefined): boolean {
  return !lastSuccess || lastSuccess.getTime() < lastSlot(d, now).getTime();
}

type Dispatched =
  | { ok: true; status: number; run?: string }
  | { ok: false; status?: number; error: string; rateLimit?: { remaining?: string; reset?: string } };

const GITHUB_ERROR_MAX = 200;

/**
 * Asks GitHub to start `d`'s workflow on main. Never throws: a refused or failed call comes back as `ok: false`
 * with GitHub's status and message. The token goes in the request only, never into what is returned or logged.
 */
async function dispatchWorkflow(d: Dispatch, token: string, fetchImpl: typeof fetch = fetch): Promise<Dispatched> {
  const url = `https://api.github.com/repos/${REPOSITORY}/actions/workflows/${d.workflow}/dispatches`;
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: "POST",
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "user-agent": USER_AGENT,
        "x-github-api-version": API_VERSION,
      },
      body: JSON.stringify({ ref: REF, inputs: d.inputs ?? {}, return_run_details: true }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    return { ok: false, error: `GitHub could not be reached: ${e instanceof Error ? e.message : String(e)}` };
  }
  const body: unknown = await res.json().catch(() => undefined);
  const field = (key: string) => {
    const v = body && typeof body === "object" ? (body as Record<string, unknown>)[key] : undefined;
    return typeof v === "string" ? v : undefined;
  };
  // 204 with nothing, or 200 with the run when GitHub honors return_run_details.
  if (res.ok) return { ok: true, status: res.status, run: field("html_url") };
  const message = (field("message") ?? res.statusText ?? "").slice(0, GITHUB_ERROR_MAX);
  const remaining = res.headers.get("x-ratelimit-remaining") ?? undefined;
  const reset = res.headers.get("x-ratelimit-reset");
  const limited = res.status === 429 || (res.status === 403 && remaining === "0");
  return {
    ok: false,
    status: res.status,
    error: `GitHub answered ${res.status}${message ? `: ${message}` : ""}`,
    ...(limited && {
      rateLimit: { remaining, reset: reset ? new Date(Number(reset) * 1000).toISOString() : undefined },
    }),
  };
}

export interface DispatchDeps {
  token: string | undefined;
  /** Each dispatch's last success, from brief_runs. */
  lastSuccess: () => Promise<Partial<Record<Dispatch["job"], Date>>>;
  /** Takes `job`'s lock; false when another tick has it or tried within the gap. */
  claim: (job: Dispatch["job"]) => Promise<boolean>;
  finish: (job: Dispatch["job"], ok: boolean, error?: string) => Promise<void>;
  fetch?: typeof fetch;
}

type Outcome = { due: false } | { due: true; skipped: string } | ({ due: true } & Dispatched);

/**
 * The tick's `dispatch` job: dispatches each workflow that is due. Never throws; `ok: false` when a due dispatch
 * failed (GitHub refused it, the lock or the record failed), which the next tick tries again.
 */
export async function runDispatches(
  deps: DispatchDeps,
  now: Date,
): Promise<{ ok: boolean; detail: Record<string, unknown> }> {
  if (!deps.token) return { ok: true, detail: { skipped: "GITHUB_DISPATCH_TOKEN is not set" } };
  const token = deps.token;
  let last: Partial<Record<Dispatch["job"], Date>>;
  try {
    last = await deps.lastSuccess();
  } catch (e) {
    // Unknown is not due here: without the record, every tick would dispatch again.
    return { ok: false, detail: { error: `Reading the last dispatches failed: ${String(e)}` } };
  }
  const outcomes = await Promise.all(
    DISPATCHES.map(async (d): Promise<[string, Outcome]> => {
      if (!isDue(d, now, last[d.job])) return [d.job, { due: false }];
      try {
        if (!(await deps.claim(d.job))) return [d.job, { due: true, skipped: "Another tick is dispatching it" }];
      } catch (e) {
        return [d.job, { due: true, ok: false, error: `Claiming the dispatch failed: ${String(e)}` }];
      }
      const result = await dispatchWorkflow(d, token, deps.fetch);
      try {
        await deps.finish(d.job, result.ok, result.ok ? undefined : result.error);
      } catch (e) {
        // Dispatched but not recorded: the next tick dispatches again, which the workflow's lock makes harmless.
        console.error(`Tick: recording the ${d.job} dispatch failed`, e);
      }
      return [d.job, { due: true, ...result }];
    }),
  );
  const ok = outcomes.every(([, o]) => !o.due || "skipped" in o || o.ok);
  return { ok, detail: Object.fromEntries(outcomes) };
}

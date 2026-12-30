import "server-only";

import { runJob } from "@/features/brief/ingest";
import { briefWriter, claimRun, finishRun, lastSuccessAt, readIngestState } from "@/features/brief/store";
import { finishEndedInterviews } from "@/features/postgame/auto-done";
import { gmailSetup, syncAll } from "@/features/travel-import/gmail/sync";
import { type Dispatch, runDispatches } from "./dispatch";
import { updateLiveWindows } from "./live";
import { BUDGET_MS, type TickJob, tickJobs } from "./tick";
import { warmCaches } from "./warm";

interface JobOutcome {
  ok: boolean;
  ms: number;
  /** What the job answered, or why it failed or timed out. */
  detail: unknown;
}

export interface TickResult {
  ok: boolean;
  jobs: Partial<Record<TickJob, JobOutcome>>;
  ms: number;
}

/** Each job, run as its own route would run it; `ok: false` when it reports a failure. */
const RUNS: Record<TickJob, (now: Date) => Promise<{ ok: boolean; detail: unknown }>> = {
  gmail: async () => {
    const setup = gmailSetup();
    if (!setup) return { ok: true, detail: { accounts: 0, skipped: "Gmail sync is not set up" } };
    // Accounts that fail are logged and counted but, as on /api/travel/gmail/sync, don't fail the run: the
    // shared Supabase project holds accounts sealed with other sites' keys (local and E2E), which always fail.
    return { ok: true, detail: await syncAll(setup) };
  },
  news: async () => {
    const result = await runJob("news", "schedule");
    return {
      ok: result.ok,
      detail: { ran: result.ran, stories: result.stories, failed: failedSources(result.sources) },
    };
  },
  media: async () => {
    const result = await runJob("media", "schedule");
    return { ok: result.ok, detail: { ran: result.ran, failed: failedSources(result.sources) } };
  },
  live: async () => ({ ok: true, detail: await updateLiveWindows(briefWriter()) }),
  dispatch: (now) =>
    runDispatches(
      {
        token: process.env.GITHUB_DISPATCH_TOKEN || undefined,
        lastSuccess: async () => {
          // Items since now: none, so this reads little more than the runs.
          const { runs } = await readIngestState(briefWriter(), new Date().toISOString());
          return Object.fromEntries(
            Object.entries(runs).flatMap(([job, r]) => (r.last_success_at ? [[job, new Date(r.last_success_at)]] : [])),
          ) as Partial<Record<Dispatch["job"], Date>>;
        },
        claim: (job) => claimRun(briefWriter(), job, DISPATCH_RETRY_SECONDS, 60),
        finish: (job, ok, error) =>
          finishRun(briefWriter(), job, ok, { github: { at: new Date().toISOString(), ok, error } }),
      },
      now,
    ),
  // Post-game interviews nobody finished are done 2 hours after the final.
  postgame: () => finishEndedInterviews(),
  warm: async () => {
    const result = await warmCaches();
    return { ok: result.ok, detail: { warmed: result.warmed, failed: result.failed } };
  },
};

/** Between two tries of one dispatch: two ticks at once dispatch once, and the next tick or the one after retries a failure. */
const DISPATCH_RETRY_SECONDS = 600;

function failedSources(sources: Record<string, { ok: boolean; error?: string }>) {
  return Object.fromEntries(Object.entries(sources).flatMap(([id, s]) => (s.ok ? [] : [[id, s.error]])));
}

/** Rejects after `ms`; the job itself goes on until the function ends. */
function within<T>(job: string, ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${job} took longer than ${ms / 1000} s`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

async function mediaLastSuccess(): Promise<Date | undefined> {
  try {
    return await lastSuccessAt(briefWriter(), "media");
  } catch (e) {
    // Unknown counts as due: the run is claimed in the database, so this never doubles one.
    console.error("Tick: reading when the media job last succeeded failed", e);
    return undefined;
  }
}

/**
 * One schedule tick (src/features/schedule/tick.ts): runs the due jobs side by side, each within its budget,
 * so one failing or hanging never stops the others, and logs each job's outcome.
 */
export async function runTick(now = new Date()): Promise<TickResult> {
  const started = Date.now();
  const due = tickJobs(now, await mediaLastSuccess());
  const settled = await Promise.allSettled(
    due.map(async (job) => {
      const t = Date.now();
      const { ok, detail } = await within(job, BUDGET_MS[job], RUNS[job](now));
      return { ok, ms: Date.now() - t, detail };
    }),
  );
  const jobs: TickResult["jobs"] = {};
  settled.forEach((r, i) => {
    const job = due[i];
    jobs[job] = r.status === "fulfilled" ? r.value : { ok: false, ms: Date.now() - started, detail: String(r.reason) };
    const outcome = jobs[job]!;
    (outcome.ok ? console.log : console.error)(
      `Tick: ${job} ${outcome.ok ? "ok" : "failed"} in ${outcome.ms} ms`,
      JSON.stringify(outcome.detail),
    );
  });
  return { ok: Object.values(jobs).every((j) => j.ok), jobs, ms: Date.now() - started };
}

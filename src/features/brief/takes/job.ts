/**
 * One run of the takes job (scripts/digest-takes.mts, hourly from .github/workflows/takes.yml): the newest
 * episodes without a digest, a few per run and a cap per day, so the free tier's daily requests are never all
 * spent here (the pregame prep shares them), and none during a live window (src/features/schedule/live-window.ts),
 * when the post-game tool needs them. The reading, downloading and storing are passed in, so the rules are
 * unit tested in tests/unit/takes-job.test.ts.
 */
import { type Digest, QuotaError } from "./digest";
import { episodeTags } from "./tag";

export interface QueuedEpisode {
  id: string;
  source: string;
  title: string;
  /** The audio file (the feed's enclosure). */
  url: string;
  publishedAt: string;
  durationSeconds?: number;
  /** Failed tries so far. */
  attempts: number;
}

export interface Audio {
  path: string;
  bytes: Uint8Array;
  mimeType: string;
  /** Removes the downloaded file. */
  dispose: () => Promise<void>;
}

export interface TakesJobDeps {
  /** Episodes waiting, newest first, and how many digests were written today (Pacific, as Gemini counts). */
  queue: () => Promise<{ episodes: QueuedEpisode[]; written: number }>;
  download: (episode: QueuedEpisode) => Promise<Audio>;
  digest: (episode: QueuedEpisode, audio: Audio) => Promise<Digest>;
  save: (episode: QueuedEpisode, digest: Digest, tags: { players: string[]; teams: string[] }) => Promise<void>;
  failed: (episode: QueuedEpisode, error: string, retryAt: string) => Promise<void>;
  teamOf: (playerId: string) => string | undefined;
  /**
   * When the live window on now ends, or undefined when none is: asked before each episode, since a run can take
   * a while. During one, the run stops and the episodes left wait, neither done nor failed, for the next run.
   */
  liveUntil: () => Promise<string | undefined>;
  now: () => number;
  log: (line: string) => void;
}

export interface TakesLimits {
  /** Digests per run. */
  perRun: number;
  /** Digests per day (midnight to midnight Pacific). */
  perDay: number;
  /** Longer episodes are skipped: one request of theirs could take a whole minute's tokens. */
  maxMinutes: number;
}

export const DEFAULT_LIMITS: TakesLimits = { perRun: 3, perDay: 12, maxMinutes: 150 };

/** A failed try waits this long, longer each time. */
const RETRY_MS = 2 * 3_600_000;
/** An episode that can't ever be digested (too long) is not tried again. */
const NEVER = "9999-01-01T00:00:00Z";

interface EpisodeResult {
  id: string;
  ok: boolean;
  takes?: number;
  error?: string;
}

export interface TakesRunResult {
  /** True when every episode tried was digested (or skipped for good) and no model was out of quota. */
  ok: boolean;
  episodes: EpisodeResult[];
  /** How many were waiting, and how many digests today's cap left for this run. */
  waiting: number;
  room: number;
  /** All models out of quota: when to come back. */
  quotaUntil?: string;
  /** Stopped for a live window: when it ends. */
  liveUntil?: string;
}

export async function runTakesJob(deps: TakesJobDeps, limits: TakesLimits = DEFAULT_LIMITS): Promise<TakesRunResult> {
  const { episodes, written } = await deps.queue();
  const room = Math.max(0, Math.min(limits.perRun, limits.perDay - written));
  const results: EpisodeResult[] = [];
  let quotaUntil: string | undefined;
  let liveUntil: string | undefined;
  let done = 0;
  for (const episode of episodes) {
    if (done >= room) break;
    liveUntil = await deps.liveUntil();
    if (liveUntil) {
      deps.log(`A game is on: the episodes left wait for the live window to end at ${liveUntil}`);
      break;
    }
    const at = new Date(deps.now()).toISOString();
    if (episode.durationSeconds && episode.durationSeconds > limits.maxMinutes * 60) {
      const error = `Longer than ${limits.maxMinutes} minutes: not digested`;
      await deps.failed(episode, error, NEVER);
      results.push({ id: episode.id, ok: true, error });
      continue;
    }
    done++;
    let audio: Audio | undefined;
    try {
      audio = await deps.download(episode);
      const digest = await deps.digest(episode, audio);
      await deps.save(episode, digest, episodeTags(digest.takes, deps.teamOf));
      deps.log(
        `${episode.id}: ${digest.takes.length} takes by ${digest.model}` +
          ` (${digest.dropped} dropped, ${digest.unchecked} unchecked)`,
      );
      results.push({ id: episode.id, ok: true, takes: digest.takes.length });
    } catch (error) {
      if (error instanceof QuotaError) {
        // Not the episode's fault: it waits for the quota, without counting as a failed try.
        quotaUntil = error.retryAt;
        deps.log(`${episode.id}: ${error.message}; next try after ${error.retryAt}`);
        results.push({ id: episode.id, ok: false, error: "quota" });
        break;
      }
      const text = (error instanceof Error ? error.message : String(error)).slice(0, 900);
      const retry = new Date(deps.now() + RETRY_MS * 2 ** episode.attempts).toISOString();
      deps.log(`${episode.id}: failed at ${at}: ${text}`);
      await deps.failed(episode, text, retry);
      results.push({ id: episode.id, ok: false, error: text });
    } finally {
      await audio?.dispose().catch(() => {});
    }
  }
  return {
    ok: !quotaUntil && results.every((r) => r.ok),
    episodes: results,
    waiting: episodes.length,
    room,
    quotaUntil,
    liveUntil,
  };
}

/**
 * What the run records in brief_runs.detail: the queue, then each episode tried. Shaped like the news job's
 * source runs (store.ts, sourceRun), since brief_ingest_state hands every job's detail to the news job.
 */
export function runDetail(
  result: TakesRunResult,
  at: string,
): Record<string, { at: string; ok: boolean; count?: number; error?: string }> {
  return {
    queue: {
      at,
      ok: !result.quotaUntil,
      count: result.waiting,
      ...(result.quotaUntil && { error: `quota until ${result.quotaUntil}` }),
    },
    ...Object.fromEntries(
      result.episodes.map((e) => [
        e.id.slice(0, 200),
        {
          at,
          ok: e.ok,
          ...(e.takes !== undefined && { count: e.takes }),
          ...(e.error && { error: e.error.slice(0, 300) }),
        },
      ]),
    ),
  };
}

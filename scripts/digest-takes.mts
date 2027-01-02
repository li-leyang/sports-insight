/**
 * The takes job: has Gemini listen to the new episodes of the shows with `takes` in src/features/brief/sources.ts
 * and stores a short digest of each (src/features/brief/takes, supabase/migrations/0018_commentator_takes.sql).
 * Run hourly by .github/workflows/takes.yml, not on Vercel: an episode is 30 to 120 MB, more than a function should
 * download and upload.
 *
 *   npm run digest:takes                      # the queue in Supabase, as the workflow runs it
 *   npm run digest:takes -- --out /tmp/takes  # also write each digest as JSON there
 *   npm run digest:takes -- --audio <url> --source hoop-collective --title "..." --out /tmp/takes
 *                                             # one episode, printed and written, nothing stored
 *
 * Needs GEMINI_API_KEY; with the queue also NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and
 * BRIEF_WRITE_TOKEN. Settings: TAKES_PER_RUN, TAKES_PER_DAY, TAKES_MAX_MINUTES, TAKES_GEMINI_MODEL,
 * TAKES_GEMINI_FALLBACK_MODEL ("none" for none), TAKES_CHECK_MODEL ("none" to keep takes unchecked).
 *
 * During a live window (a covered game from shortly before tip-off until a while after the final, see
 * src/features/schedule/live-window.ts) the queue run does nothing and the episodes wait for the first run after
 * it, so the post-game tool has the free quota. The window comes from `live_busy_until`, which answers only when
 * the window on now ends.
 */
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { mediaSourceOf, TAKES_SOURCES } from "@/features/brief/sources";
import { digestEpisode, type Digest } from "@/features/brief/takes/digest";
import { type Audio, DEFAULT_LIMITS, type QueuedEpisode, runDetail, runTakesJob } from "@/features/brief/takes/job";
import { offlineLexicon } from "@/features/trending/offline-lexicon";
import { geminiClient } from "@/lib/gemini/client";
import { nextPacificMidnight, retryAt } from "@/lib/gemini/quota";

/** A plain name: nothing about who runs it. */
const USER_AGENT = "sports-insight-takes/1.0";
/** An episode bigger than this isn't downloaded. */
const MAX_BYTES = 400 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 10 * 60_000;
/** Episodes older than this are left alone (the first run doesn't digest a backlog). */
const QUEUE_DAYS = 3;
const MAX_ATTEMPTS = 3;
/** The run is the brief's `takes` job (brief_runs): its lock and the section's "Updated" time. */
const JOB = "takes";

const DEFAULT_MODEL = "gemini-helium";
const DEFAULT_FALLBACK = "gemini-3.5-flash-lite";
const DEFAULT_CHECK_MODEL = "gemini-transcribe-1";

const setting = (name: string, fallback: string) => process.env[name]?.trim() || fallback;
const number = (name: string, fallback: number) => {
  // An unset repository variable reaches the job as "", which Number() reads as 0.
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

const { values: args } = parseArgs({
  options: {
    out: { type: "string" },
    audio: { type: "string" },
    source: { type: "string" },
    title: { type: "string" },
  },
});

/** Downloads the episode to a temporary file, keeping its bytes for the checks. */
async function download(episode: { url: string }): Promise<Audio> {
  const res = await fetch(episode.url, {
    headers: { "user-agent": USER_AGENT, accept: "audio/*" },
    redirect: "follow",
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) throw new Error(`Episode too big (${declared} bytes)`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error(`Episode too big (over ${MAX_BYTES} bytes)`);
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const type = res.headers.get("content-type")?.split(";")[0].trim() ?? "";
  const mimeType = type.startsWith("audio/") ? type : /\.m4a(\?|$)/i.test(res.url) ? "audio/mp4" : "audio/mpeg";
  const dir = await mkdtemp(join(tmpdir(), "takes-"));
  const path = join(dir, mimeType === "audio/mp4" ? "episode.m4a" : "episode.mp3");
  await writeFile(path, bytes);
  return { path, bytes, mimeType, dispose: () => rm(dir, { recursive: true, force: true }) };
}

function digester() {
  const ai = geminiClient();
  // Gemini Transcribe is on v1beta only.
  const checker = geminiClient({ apiVersion: "v1beta" });
  if (!ai || !checker) throw new Error("Set GEMINI_API_KEY");
  const { lex, teamOf, names } = offlineLexicon("data");
  const fallback = setting("TAKES_GEMINI_FALLBACK_MODEL", DEFAULT_FALLBACK);
  const primary = setting("TAKES_GEMINI_MODEL", DEFAULT_MODEL);
  const check = setting("TAKES_CHECK_MODEL", DEFAULT_CHECK_MODEL);
  const models = [primary, ...(fallback !== "none" && fallback !== primary ? [fallback] : [])];
  const digest = (episode: QueuedEpisode, audio: Audio): Promise<Digest> => {
    const source = mediaSourceOf(episode.source);
    return digestEpisode(
      {
        files: ai.files,
        models: { generateContent: (p) => (p.model === check ? checker : ai).models.generateContent(p) },
      },
      {
        show: source?.name ?? episode.source,
        hosts: source?.hosts ?? [],
        title: episode.title,
        publishedAt: episode.publishedAt,
        mixed: Boolean(source?.nbaOnly),
        durationSeconds: episode.durationSeconds,
        aliases: source?.aliases,
      },
      audio,
      {
        models,
        checkModel: check === "none" ? undefined : check,
        lex,
        names,
        retryAt: (message) => retryAt(message, Date.now()),
        log: (line) => console.log(`  ${line}`),
      },
    );
  };
  return { digest, teamOf, models, check };
}

async function writeOut(episode: QueuedEpisode, digest: Digest, tags: { players: string[]; teams: string[] }) {
  if (!args.out) return;
  await mkdir(args.out, { recursive: true });
  const file = join(args.out, `${episode.id.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 120)}.json`);
  await writeFile(
    file,
    `${JSON.stringify({ episode, generatedAt: new Date().toISOString(), ...digest, tags }, null, 2)}\n`,
  );
  console.log(`  wrote ${file}`);
}

/** One episode from its audio address, nothing stored: for trying the prompt and the checks. */
async function single(url: string) {
  const { digest, teamOf, models, check } = digester();
  const source = args.source ?? "hoop-collective";
  if (!mediaSourceOf(source)) throw new Error(`No media source ${source}`);
  const episode: QueuedEpisode = {
    id: `${source}:${url.split("/").pop()}`,
    source,
    title: args.title ?? "",
    url,
    publishedAt: new Date().toISOString(),
    attempts: 0,
  };
  console.log(`Digesting ${url} with ${models.join(", ")} (checked by ${check})`);
  const result = await runTakesJob(
    {
      queue: async () => ({ episodes: [episode], written: 0 }),
      download,
      digest,
      save: async (e, d, tags) => {
        console.log(JSON.stringify({ ...d, tags }, null, 2));
        await writeOut(e, d, tags);
      },
      failed: async (_e, error) => console.error(`Failed: ${error}`),
      teamOf,
      // One episode by hand: no live window applies.
      liveUntil: async () => undefined,
      now: Date.now,
      log: (line) => console.log(line),
    },
    { ...DEFAULT_LIMITS, perRun: 1, perDay: 1, maxMinutes: 600 },
  );
  if (!result.ok) process.exitCode = 1;
}

async function queued() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const token = process.env.BRIEF_WRITE_TOKEN;
  if (!url || !key || !token || !process.env.GEMINI_API_KEY) {
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, BRIEF_WRITE_TOKEN and GEMINI_API_KEY",
    );
  }
  const db = createClient(url, key, { auth: { persistSession: false } });
  const rpc = async <T,>(name: string, params: Record<string, unknown>): Promise<T> => {
    const { data, error } = await db.rpc(name, { token, ...params });
    if (error) throw new Error(`${name} failed: ${JSON.stringify(error)}`);
    return data as T;
  };

  // Unknown counts as no window (as for the trade cards): a missing function or a hiccup never stops the takes.
  const liveUntil = async () => {
    try {
      return (await rpc<string | null>("live_busy_until", {})) ?? undefined;
    } catch (error) {
      console.log(`::warning::Reading the live window failed: ${error instanceof Error ? error.message : error}`);
      return undefined;
    }
  };
  const live = await liveUntil();
  if (live) {
    console.log(
      `A game is on: the takes wait for the live window to end at ${live}, leaving Gemini to the post-game tool.`,
    );
    return;
  }

  const { digest, teamOf, models, check } = digester();
  const limits = {
    perRun: number("TAKES_PER_RUN", DEFAULT_LIMITS.perRun),
    perDay: number("TAKES_PER_DAY", DEFAULT_LIMITS.perDay),
    maxMinutes: number("TAKES_MAX_MINUTES", DEFAULT_LIMITS.maxMinutes),
  };
  // A run may take a while (minutes per episode); one that never finished counts as over after an hour.
  if (!(await rpc<boolean>("claim_brief_run", { job: JOB, min_gap_seconds: 300, stale_seconds: 3600 }))) {
    console.log("Another takes run is going, or one just ran.");
    return;
  }
  const started = new Date().toISOString();
  const detail: ReturnType<typeof runDetail> = {};
  let ok = false;
  try {
    console.log(`Takes with ${models.join(", ")} (checked by ${check}); ${JSON.stringify(limits)}`);
    const result = await runTakesJob(
      {
        queue: async () => {
          const now = Date.now();
          const q = await rpc<{
            episodes: {
              id: string;
              source: string;
              title: string;
              url: string;
              published_at: string;
              duration_seconds: number | null;
              attempts: number;
            }[];
            written: number;
          }>("takes_queue", {
            sources: TAKES_SOURCES.map((s) => s.id),
            since: new Date(now - QUEUE_DAYS * 86_400_000).toISOString(),
            max_count: 20,
            max_attempts: MAX_ATTEMPTS,
            // Gemini's daily limits start over at midnight Pacific.
            count_since: new Date(nextPacificMidnight(now).getTime() - 86_400_000).toISOString(),
          });
          console.log(`${q.episodes.length} episodes waiting; ${q.written} digests written today`);
          return {
            written: q.written,
            episodes: q.episodes.map((e) => ({
              id: e.id,
              source: e.source,
              title: e.title,
              url: e.url,
              publishedAt: e.published_at,
              durationSeconds: e.duration_seconds ?? undefined,
              attempts: e.attempts,
            })),
          };
        },
        download,
        digest,
        save: async (episode, d, tags) => {
          await rpc("save_episode_takes", {
            episode_id: episode.id,
            takes: d.takes,
            players: tags.players,
            teams: tags.teams,
            model: d.model,
          });
          await writeOut(episode, d, tags);
        },
        failed: (episode, error, retry) =>
          rpc("episode_takes_failed", { episode_id: episode.id, error, retry_at: retry }),
        teamOf,
        liveUntil,
        now: Date.now,
        log: (line) => console.log(line),
      },
      limits,
    );
    Object.assign(detail, runDetail(result, started));
    ok = result.ok;
    // Out of free quota is expected now and then: the run says so and the next one goes on. Anything else fails it.
    if (result.quotaUntil) console.log(`::warning::Gemini is out of free quota until ${result.quotaUntil}`);
    if (result.episodes.some((e) => !e.ok && e.error !== "quota")) process.exitCode = 1;
  } finally {
    await rpc("finish_brief_run", { job: JOB, ok, detail });
  }
}

if (args.audio) await single(args.audio);
else await queued();

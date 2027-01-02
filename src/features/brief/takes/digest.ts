/**
 * Digests one episode: Gemini listens to the whole audio (uploaded with the Files API) and answers with its
 * takes in JSON (schema.ts); then each take's moment is cut out of the MP3 (mp3.ts) and transcribed on its own by
 * a second model, and a take is kept only if its quote, or what it is about, is heard there (verify.ts). Tagged
 * with the app's ESPN ids (tag.ts). Unit tested with a stand-in client in tests/unit/takes-digest.test.ts.
 *
 * The free tier's limits are per model: when the first model is out of quota or busy, the next takes over; when
 * all are, QuotaError says when to come back and the job stops for this run.
 */
import type { GenerateContentResponse, GoogleGenAI } from "@google/genai";
import { type Lexicon, matchNba } from "@/features/trending/match";
import { glossaryOf, withZhNames, type ZhNames } from "@/i18n/zh-names";
import { mp3Slice } from "./mp3";
import { episodePrompt, type EpisodeInfo, SYSTEM_PROMPT, TRANSCRIBE_PROMPT } from "./prompt";
import { draftTakes, RESPONSE_SCHEMA, type StoredTake } from "./schema";
import { tagTake } from "./tag";
import { checkTake, WINDOW } from "./verify";

/** Every model asked is out of free quota (or busy): try again at `retryAt` (ISO). */
export class QuotaError extends Error {
  readonly retryAt: string;
  constructor(message: string, retryAt: string) {
    super(message);
    this.name = "QuotaError";
    this.retryAt = retryAt;
  }
}

type GeminiFiles = Pick<GoogleGenAI["files"], "upload" | "get" | "delete">;
export interface Gemini {
  files: GeminiFiles;
  models: Pick<GoogleGenAI["models"], "generateContent">;
}

export interface DigestOptions {
  /** The models to listen with, in order. */
  models: string[];
  /** The model that transcribes a take's moment to check it; none to keep takes unchecked (without quotes). */
  checkModel?: string;
  lex: Lexicon;
  /**
   * The site's Chinese names: the glossary the model gets (every team, and the players the title names), and the
   * names it still left in English in the Chinese summaries (zh-names.ts). None to leave the summaries as written.
   */
  names?: ZhNames;
  /** When a quota error doesn't say: in a minute (retryAt in quota.ts decides). */
  retryAt: (message: string) => string;
  log?: (line: string) => void;
  /** How long to wait for an upload to be ready, and between looks. */
  activeTimeoutMs?: number;
  pollMs?: number;
}

export interface Digest {
  /** The model that wrote it, as the API names it. */
  model: string;
  nba: boolean;
  takes: StoredTake[];
  /** Takes the model gave that were dropped: malformed, or not heard at their time. */
  dropped: number;
  /** Takes kept unchecked because the checking model was unavailable. */
  unchecked: number;
}

const status = (error: unknown) =>
  typeof error === "object" && error && "status" in error ? Number((error as { status: unknown }).status) : 0;
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
/** Out of quota (429), or the model is overloaded or down (500, 503): another model may answer. */
const unavailable = (error: unknown) => [429, 500, 503, 504].includes(status(error));

/**
 * The episode's takes. `audio` is the episode's bytes and `path` the same file on disk (uploaded from there);
 * `mimeType` as the episode's server gave it.
 */
export async function digestEpisode(
  ai: Gemini,
  episode: EpisodeInfo & { durationSeconds?: number; aliases?: Record<string, string> },
  audio: { path: string; bytes: Uint8Array; mimeType: string },
  options: DigestOptions,
): Promise<Digest> {
  const log = options.log ?? (() => {});
  const glossary = options.names ? episodeGlossary(episode.title, options.lex, options.names) : [];
  const uploaded = await ai.files.upload({ file: audio.path, config: { mimeType: audio.mimeType } });
  try {
    const file = await whenActive(ai.files, uploaded, options);
    let answer: { text: string; model: string } | undefined;
    let quota: string | undefined;
    for (const model of options.models) {
      try {
        const res: GenerateContentResponse = await ai.models.generateContent({
          model,
          contents: [
            {
              role: "user",
              parts: [
                { fileData: { fileUri: file.uri, mimeType: file.mimeType ?? audio.mimeType } },
                { text: episodePrompt(episode, glossary) },
              ],
            },
          ],
          config: {
            systemInstruction: SYSTEM_PROMPT,
            responseMimeType: "application/json",
            responseJsonSchema: RESPONSE_SCHEMA,
            temperature: 0.2,
            maxOutputTokens: 16_384,
          },
        });
        if (!res.text)
          throw new Error(`${model} answered nothing (${res.candidates?.[0]?.finishReason ?? "no reason"})`);
        answer = { text: res.text, model: res.modelVersion ?? model };
        log(`${model}: ${JSON.stringify(res.usageMetadata?.promptTokenCount ?? 0)} tokens in`);
        break;
      } catch (error) {
        if (!unavailable(error)) throw error;
        log(`${model} unavailable (${status(error)}): ${message(error).slice(0, 300)}`);
        const at = options.retryAt(message(error));
        quota = !quota || at < quota ? at : quota;
      }
    }
    if (!answer) throw new QuotaError(`No model available: ${options.models.join(", ")}`, quota ?? options.retryAt(""));

    let json: unknown;
    try {
      json = JSON.parse(answer.text);
    } catch {
      throw new Error(`${answer.model} answered with something other than JSON`);
    }
    const drafts = draftTakes(json, { durationSeconds: episode.durationSeconds, aliases: episode.aliases });
    if (!drafts) throw new Error(`${answer.model} answered outside the schema`);

    let checking = Boolean(options.checkModel);
    const takes: StoredTake[] = [];
    let dropped = drafts.dropped;
    let unchecked = 0;
    for (const draft of drafts.takes) {
      let transcript: string | undefined;
      if (checking) {
        const clip = mp3Slice(audio.bytes, draft.at - WINDOW.before, draft.at + WINDOW.after);
        if (!clip) {
          // Not an MP3 (or past its end): nothing to listen to.
          log(`no MP3 audio at ${draft.at}s to check`);
        } else {
          try {
            const res = await ai.models.generateContent({
              model: options.checkModel!,
              contents: [
                {
                  role: "user",
                  parts: [
                    { inlineData: { data: Buffer.from(clip).toString("base64"), mimeType: "audio/mpeg" } },
                    { text: TRANSCRIBE_PROMPT },
                  ],
                },
              ],
            });
            // The text parts (Gemini Transcribe adds others, with the audio's timing, that aren't needed here).
            transcript = (res.candidates?.[0]?.content?.parts ?? []).flatMap((p) => p.text ?? []).join("");
          } catch (error) {
            if (!unavailable(error)) throw error;
            log(`${options.checkModel} unavailable (${status(error)}): takes kept unchecked, without quotes`);
            checking = false;
          }
        }
      }
      const verdict = checkTake(draft, transcript);
      if (!verdict) {
        log(`dropped the take at ${draft.at}s: not heard there`);
        dropped++;
        continue;
      }
      if (verdict.check === "unchecked") unchecked++;
      const ids = tagTake(draft, options.lex);
      takes.push({
        ...(draft.speaker && { speaker: draft.speaker }),
        players: ids.players,
        teams: ids.teams,
        names: [...draft.players, ...draft.teams].slice(0, 10),
        zh: options.names ? withZhNames(draft.zh, options.names, ids) : draft.zh,
        en: draft.en,
        ...(verdict.keepQuote && draft.quote && { quote: draft.quote }),
        at: draft.at,
        strong: draft.strong,
        check: verdict.check,
      });
    }
    return { model: answer.model, nba: drafts.nba && takes.length > 0, takes, dropped, unchecked };
  } finally {
    // Uploads are kept 48 hours otherwise; nothing needs them after this.
    await ai.files.delete({ name: uploaded.name! }).catch(() => {});
  }
}

/** The glossary for an episode: the players its title names, then every team (a handful of tokens). */
function episodeGlossary(title: string, lex: Lexicon, names: ZhNames) {
  const named = matchNba(title, lex, true);
  return glossaryOf(names, { players: named?.players, teams: [...(named?.teams ?? []), ...names.teams.keys()] });
}

/** The uploaded file once the API is done processing it. */
async function whenActive(
  files: GeminiFiles,
  file: Awaited<ReturnType<GeminiFiles["upload"]>>,
  { activeTimeoutMs = 300_000, pollMs = 3_000 }: Pick<DigestOptions, "activeTimeoutMs" | "pollMs">,
) {
  const started = Date.now();
  let f = file;
  while (f.state === "PROCESSING") {
    if (Date.now() - started > activeTimeoutMs) throw new Error(`Upload ${file.name} still processing`);
    await new Promise((resolve) => setTimeout(resolve, pollMs));
    f = await files.get({ name: file.name! });
  }
  if (f.state === "FAILED" || !f.uri) throw new Error(`Upload ${file.name} failed: ${JSON.stringify(f.error ?? {})}`);
  return f as typeof f & { uri: string };
}

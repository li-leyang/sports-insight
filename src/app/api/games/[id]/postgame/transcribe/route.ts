import { AUDIO_MAX_BYTES } from "@/features/postgame/inputs";
import { postgameModels } from "@/features/postgame/provider";
import { ensureSession, finishRun, NotReady, refundRun, startRun } from "@/features/postgame/store";
import { failureCode } from "@/features/postgame/models";
import { transcribe } from "@/features/postgame/translate";
import { getAllowedUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 150;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** What browsers record (Chrome and Firefox: WebM or Ogg with Opus; Safari: MP4 with AAC), and common files. */
const AUDIO_TYPES = /^audio\/(webm|ogg|mp4|mpeg|aac|wav|x-m4a)$/;

/**
 * A recorded answer (the request body is the audio, at most 4 MB) to an English transcript she can edit before
 * translating. Within her limits; a run the shared free quota turned away is given back.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/games/[id]/postgame/transcribe">) {
  const [{ id }, user, supabase] = await Promise.all([params, getAllowedUser(), createClient()]);
  if (!user || !supabase) return json({ error: "not_signed_in" }, 401);
  const models = postgameModels("transcribe", process.env);
  if (!models.length) return json({ error: "not_configured" }, 503);
  const mimeType = (request.headers.get("content-type") ?? "").split(";")[0].trim();
  if (!/^\d{1,20}$/.test(id) || !AUDIO_TYPES.test(mimeType)) return json({ error: "invalid" }, 400);
  if (Number(request.headers.get("content-length") ?? 0) > AUDIO_MAX_BYTES) return json({ error: "too_long" }, 413);
  const data = new Uint8Array(await request.arrayBuffer());
  if (!data.length) return json({ error: "invalid" }, 400);
  if (data.length > AUDIO_MAX_BYTES) return json({ error: "too_long" }, 413);
  try {
    const session = await ensureSession(supabase, id);
    const started = await startRun(supabase, { sessionId: session.id, kind: "transcribe", model: models[0] });
    if (!("id" in started)) return json({ error: "rate_limited", retryAt: started.retryAt }, 429);
    const t0 = Date.now();
    const result = await transcribe({ data, mimeType }, models);
    if (!result.ok) {
      const turnedAway = result.failure.code === "provider_quota" || result.failure.code === "provider_busy";
      if (turnedAway) await refundRun(supabase, started.id);
      await finishRun(supabase, started.id, {
        status: "failed",
        error: result.failure.code,
        latencyMs: Date.now() - t0,
      });
      return json(
        {
          error: failureCode(result.failure),
          ...(result.failure.code === "provider_quota" && { retryAt: result.failure.retryAt }),
        },
        turnedAway ? 503 : 502,
      );
    }
    await finishRun(supabase, started.id, { status: "done", model: result.model, latencyMs: Date.now() - t0 });
    return json({ text: result.text, model: result.model });
  } catch (error) {
    if (error instanceof NotReady) return json({ error: "not_ready" }, 503);
    console.error(`Transcribing for ${id} failed`, error);
    return json({ error: "api" }, 502);
  }
}

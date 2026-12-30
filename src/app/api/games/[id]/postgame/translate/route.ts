import { after } from "next/server";
import { translateSchema } from "@/features/postgame/inputs";
import { splitParagraphs } from "@/features/postgame/paragraphs";
import { postgameModels } from "@/features/postgame/provider";
import { ensureSession, finishRun, NotReady, refundRun, saveTranslation, startRun } from "@/features/postgame/store";
import { namesOf, translateParagraphs, type TranslateEvent } from "@/features/postgame/translate";
import { getAllowedUser } from "@/lib/auth";
import { getLiveGameFetched } from "@/lib/espn/client";
import { createClient } from "@/lib/supabase/server";

/** Vercel Hobby with fluid compute allows up to 300 seconds. */
export const maxDuration = 300;
/** Translating stops here, so the end is saved before the platform's limit. */
const BUDGET_MS = 270_000;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/**
 * A player's answer to Chinese, streamed as NDJSON events (src/features/postgame/translate.ts): the English
 * paragraphs first, then each paragraph's Chinese as it is written, then the saved translation. The run finishes
 * and is saved even if the page is closed. Within her limits. When the free quota (hers, or the shared one) turns
 * it away, the answer is kept as pending, to translate later in one tap (`pendingId`, sent back to finish it).
 */
export async function POST(request: Request, { params }: RouteContext<"/api/games/[id]/postgame/translate">) {
  const t0 = Date.now();
  const [{ id }, user, supabase] = await Promise.all([params, getAllowedUser(), createClient()]);
  if (!user || !supabase) return json({ error: "not_signed_in" }, 401);
  const models = postgameModels("translate", process.env);
  if (!models.length) return json({ error: "not_configured" }, 503);
  const input = translateSchema.safeParse(await request.json().catch(() => undefined));
  if (!input.success || !/^\d{1,20}$/.test(id)) return json({ error: "invalid" }, 400);
  const paragraphs = splitParagraphs(input.data.source);
  if (!paragraphs.length) return json({ error: "invalid" }, 400);

  let session;
  let started;
  try {
    session = await ensureSession(supabase, id);
    started = await startRun(supabase, { sessionId: session.id, kind: "translate", model: models[0] });
  } catch (error) {
    if (error instanceof NotReady) return json({ error: "not_ready" }, 503);
    throw error;
  }
  const sessionId = session.id;
  const keep = (): Promise<string | undefined> =>
    input.data.pendingId
      ? Promise.resolve(input.data.pendingId)
      : saveTranslation(supabase, sessionId, {
          playerId: input.data.playerId,
          input: input.data.input,
          source: input.data.source,
          transcribeModel: input.data.transcribeModel,
        })
          .then((saved) => saved.id)
          .catch((error: unknown) => {
            console.error("Keeping a pending answer failed", error);
            return undefined;
          });
  if (!("id" in started)) {
    return json({ error: "rate_limited", retryAt: started.retryAt, pendingId: await keep() }, 429);
  }
  const runId = started.id;
  const game = (await getLiveGameFetched(id).catch(() => undefined))?.data;
  const speaker = input.data.playerId
    ? [game?.home, game?.away].flatMap((s) => s?.players ?? []).find((p) => p.id === input.data.playerId)?.name
    : undefined;

  let open = true;
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start: (c) => {
      controller = c;
    },
    cancel: () => {
      open = false;
    },
  });
  const emit = (event: TranslateEvent) => {
    if (!open) return;
    try {
      controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
    } catch {
      open = false;
    }
  };
  const close = () => {
    if (!open) return;
    open = false;
    try {
      controller.close();
    } catch {
      // Already closed by the reader.
    }
  };

  emit({ type: "paragraphs", en: paragraphs });
  const run = (async () => {
    const result = await translateParagraphs(paragraphs, namesOf(game), speaker, models, emit, t0 + BUDGET_MS);
    if (!result.ok) {
      const turnedAway = ["provider_quota", "quota_daily", "provider_busy"].includes(result.code);
      if (turnedAway) await refundRun(supabase, runId);
      await finishRun(supabase, runId, { status: "failed", error: result.code, latencyMs: Date.now() - t0 });
      const pendingId = turnedAway ? await keep() : undefined;
      emit({ type: "error", code: result.code, retryAt: result.retryAt, ...(pendingId && { pendingId }) });
      return;
    }
    const saved = await saveTranslation(supabase, sessionId, {
      pendingId: input.data.pendingId,
      playerId: input.data.playerId,
      input: input.data.input,
      source: input.data.source,
      paragraphs: paragraphs.map((en, i) => ({ en, zh: result.zh[i] })),
      model: result.model,
      transcribeModel: input.data.transcribeModel,
    }).catch((error: unknown) => {
      console.error("Saving a translation failed", error);
      return undefined;
    });
    await finishRun(supabase, runId, { status: "done", model: result.model, latencyMs: Date.now() - t0 });
    emit({ type: "done", id: saved?.id, model: result.model });
  })()
    .catch((error: unknown) => {
      console.error(`Translating for ${id} failed`, error);
      emit({ type: "error", code: "api" });
    })
    .finally(close);
  after(run);

  return new Response(body, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
}

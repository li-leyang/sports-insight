import { after } from "next/server";
import { encodeEvent, type FailureCode, type PrepEvent } from "@/features/prep/events";
import { runPrep } from "@/features/prep/generate";
import { prepInputSchema } from "@/features/prep/inputs";
import { chooseModel } from "@/features/prep/provider";
import { startPrep } from "@/features/prep/store";
import { getAllowedUser } from "@/lib/auth";
import { getGame } from "@/lib/espn/client";
import { createClient } from "@/lib/supabase/server";
import { getTimeZone } from "@/lib/time-zone";

/** Vercel Hobby with fluid compute allows up to 300 seconds. */
export const maxDuration = 300;

/**
 * How long the model may write, from the request's start: the rest of the 300 seconds saves what it wrote and
 * closes the stream, so a long research run ends as a clearly marked partial prep instead of being cut off.
 */
const WRITING_BUDGET_MS = 270_000;

const failure = (code: FailureCode, status: number, extra: { retryAt?: string } = {}) =>
  Response.json({ error: code, ...extra }, { status, headers: { "cache-control": "no-store" } });

/**
 * Writes a pregame prep for a game and streams it back as NDJSON events (src/features/prep/events.ts). The
 * run is saved as it goes and finishes even if the page is closed. Signed-in, allowlisted readers only (the
 * proxy skips API routes, so the check is here), within their rate limit.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/games/[id]/prep">) {
  const started = Date.now();
  const choice = chooseModel(process.env);
  if (!choice) return failure("not_configured", 503);
  const [{ id }, user, supabase] = await Promise.all([params, getAllowedUser(), createClient()]);
  if (!user || !supabase) return failure("not_signed_in", 401);

  const input = prepInputSchema.safeParse(await request.json().catch(() => undefined));
  if (!input.success) return failure("invalid", 400);
  const [game, timeZone] = await Promise.all([getGame(id).catch(() => null), getTimeZone()]);
  if (!game) return failure("not_found", 404);

  const start = await startPrep(supabase, game.id, input.data, choice.provider, choice.models[0]);
  if (start === "not_set_up") return failure("not_set_up", 503);
  if (!("id" in start)) return failure("rate_limited", 429, { retryAt: start.retryAt });

  let open = true;
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start: (c) => {
      controller = c;
    },
    // The reader left (closed the page): the run carries on and is saved; only the stream stops.
    cancel: () => {
      open = false;
    },
  });
  const emit = (event: PrepEvent) => {
    if (!open) return;
    try {
      controller.enqueue(encoder.encode(encodeEvent(event)));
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

  emit({ type: "started", id: start.id, createdAt: start.createdAt });
  const run = runPrep({
    supabase,
    prepId: start.id,
    game,
    input: input.data,
    choice,
    timeZone,
    deadline: started + WRITING_BUDGET_MS,
    emit,
  }).finally(close);
  // Keeps the function alive until the run is saved, even after the reader disconnects.
  after(run);

  return new Response(body, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
}

import { after } from "next/server";
import { encodeEvent, type FailureCode, type PrepEvent } from "@/features/prep/events";
import { groundingText, groundingUrls } from "@/features/prep/grounding";
import { gameFacts } from "@/features/prep/grounding-data";
import { checkModels } from "@/features/prep/provider";
import { readPrep } from "@/features/prep/store";
import { checkPrep } from "@/features/prep/verify/run";
import { getAllowedUser } from "@/lib/auth";
import { getGame } from "@/lib/espn/client";
import { createClient } from "@/lib/supabase/server";
import { getTimeZone } from "@/lib/time-zone";

/** Vercel Hobby with fluid compute allows up to 300 seconds. */
export const maxDuration = 300;

/** How long the check may take, from the request's start, leaving time to save it. */
const CHECK_BUDGET_MS = 270_000;

const failure = (code: FailureCode, status: number) =>
  Response.json({ error: code }, { status, headers: { "cache-control": "no-store" } });

/**
 * Checks one of her finished preps' facts (src/features/prep/verify) and streams the steps and the result as
 * NDJSON events (src/features/prep/events.ts). An unchanged prep is answered from its saved check without
 * asking any model. Signed-in, allowlisted readers only, for their own preps (the table's policies).
 */
export async function POST(_request: Request, { params }: RouteContext<"/api/games/[id]/prep/[prepId]/verify">) {
  const started = Date.now();
  const models = checkModels(process.env);
  if (!models) return failure("not_configured", 503);
  const [{ id, prepId }, user, supabase] = await Promise.all([params, getAllowedUser(), createClient()]);
  if (!user || !supabase) return failure("not_signed_in", 401);
  if (!/^[0-9a-f-]{36}$/i.test(prepId)) return failure("not_found", 404);
  const prep = await readPrep(supabase, prepId);
  if (!prep || prep.gameId !== id) return failure("not_found", 404);
  if (prep.status !== "done" && prep.status !== "partial") return failure("invalid", 409);
  const [game, timeZone] = await Promise.all([getGame(id).catch(() => null), getTimeZone()]);
  if (!game) return failure("not_found", 404);

  let open = true;
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start: (c) => {
      controller = c;
    },
    // The reader left: the check carries on and is saved.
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

  const run = (async () => {
    const facts = await gameFacts(game, timeZone);
    const result = await checkPrep({
      supabase,
      prep,
      siteData: groundingText(facts),
      dataUrl: groundingUrls(facts)[0],
      models,
      deadline: started + CHECK_BUDGET_MS,
      emit,
    });
    emit({ type: "checked", ...result });
  })()
    .catch((error: unknown) => {
      console.error(`Checking prep ${prepId} failed`, error);
      emit({ type: "error", code: "api" });
    })
    .finally(close);
  // Keeps the function alive until the check is saved, even after the reader disconnects.
  after(run);

  return new Response(body, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-accel-buffering": "no",
    },
  });
}

import { describe, expect, it } from "vitest";
import { encodeEvent, type PrepEvent, readEvents } from "@/features/prep/events";

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      chunks.forEach((c) => controller.enqueue(encoder.encode(c)));
      controller.close();
    },
  });
}

describe("prep event stream", () => {
  it("reads events split anywhere across chunks, Chinese characters included", async () => {
    const events: PrepEvent[] = [
      { type: "started", id: "a", createdAt: "2026-12-29T00:00:00Z" },
      { type: "text", text: "今晚这场球" },
      { type: "done", status: "done" },
    ];
    const wire = events.map(encodeEvent).join("");
    const bytes = new TextEncoder().encode(wire);
    // Split mid-character: the decoder must hold the partial bytes.
    const cut = wire.indexOf("今") + 1;
    const decoder = new TextDecoder();
    const chunks = [decoder.decode(bytes.slice(0, cut)), decoder.decode(bytes.slice(cut))];
    expect(chunks.join("")).not.toBe(wire); // the naive split really does break the character
    const seen: PrepEvent[] = [];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, cut));
        controller.enqueue(bytes.slice(cut));
        controller.close();
      },
    });
    await readEvents(stream, (e) => seen.push(e));
    expect(seen).toEqual(events);
  });

  it("skips a broken line and reads a last line without a newline", async () => {
    const seen: PrepEvent[] = [];
    await readEvents(streamOf(['{"type":"phase","phase":"wri', "\n", '{"type":"done","status":"partial"}']), (e) =>
      seen.push(e),
    );
    expect(seen).toEqual([{ type: "done", status: "partial" }]);
  });
});

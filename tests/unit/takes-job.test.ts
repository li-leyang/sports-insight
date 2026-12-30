import { describe, expect, it, vi } from "vitest";
import { type Digest, QuotaError } from "@/features/brief/takes/digest";
import { type QueuedEpisode, runTakesJob, type TakesJobDeps } from "@/features/brief/takes/job";

const NOW = Date.parse("2026-12-29T12:00:00Z");

const episode = (id: string, over: Partial<QueuedEpisode> = {}): QueuedEpisode => ({
  id,
  source: "hoop-collective",
  title: id,
  url: `https://example.com/${id}.mp3`,
  publishedAt: "2026-12-28T10:00:00Z",
  durationSeconds: 3600,
  attempts: 0,
  ...over,
});

const digest: Digest = {
  model: "gemini-helium",
  nba: true,
  takes: [
    {
      speaker: "Brian Windhorst",
      players: ["3136195"],
      teams: ["18"],
      names: ["Karl-Anthony Towns"],
      zh: "观点",
      en: "A take.",
      at: 218,
      strong: false,
      check: "quote",
    },
  ],
  dropped: 0,
  unchecked: 0,
};

function deps(episodes: QueuedEpisode[], written = 0, over: Partial<TakesJobDeps> = {}) {
  const disposed: string[] = [];
  const d = {
    queue: vi.fn(async () => ({ episodes, written })),
    download: vi.fn(async (e: QueuedEpisode) => ({
      path: `/tmp/${e.id}.mp3`,
      bytes: new Uint8Array(),
      mimeType: "audio/mpeg",
      dispose: async () => void disposed.push(e.id),
    })),
    digest: vi.fn(async () => digest),
    save: vi.fn(async () => {}),
    failed: vi.fn(async () => {}),
    teamOf: (id: string) => (id === "3136195" ? "18" : undefined),
    liveUntil: vi.fn(async (): Promise<string | undefined> => undefined),
    now: () => NOW,
    log: () => {},
    ...over,
  } satisfies TakesJobDeps;
  return { d, disposed };
}

describe("the takes job", () => {
  it("digests the newest episodes, a few per run, and stores each with its ids", async () => {
    const { d, disposed } = deps([episode("a"), episode("b"), episode("c"), episode("d")]);
    const result = await runTakesJob(d, { perRun: 3, perDay: 12, maxMinutes: 150 });
    expect(d.digest).toHaveBeenCalledTimes(3);
    expect(vi.mocked(d.save).mock.calls.map((c) => c[0])).toMatchObject([{ id: "a" }, { id: "b" }, { id: "c" }]);
    expect(vi.mocked(d.save).mock.calls[0][2]).toEqual({ players: ["3136195"], teams: ["18"] });
    expect(disposed).toEqual(["a", "b", "c"]);
    expect(result).toMatchObject({ ok: true, waiting: 4, room: 3 });
  });

  it("stops at the day's cap", async () => {
    const { d } = deps([episode("a"), episode("b")], 11);
    const result = await runTakesJob(d, { perRun: 3, perDay: 12, maxMinutes: 150 });
    expect(d.digest).toHaveBeenCalledTimes(1);
    expect(result.room).toBe(1);
    const full = deps([episode("a")], 12);
    expect((await runTakesJob(full.d, { perRun: 3, perDay: 12, maxMinutes: 150 })).episodes).toEqual([]);
    expect(full.d.download).not.toHaveBeenCalled();
  });

  it("stops for the run when every model is out of quota, without counting it against the episode", async () => {
    const { d, disposed } = deps([episode("a"), episode("b")], 0, {
      digest: vi.fn(async () => {
        throw new QuotaError("No model available", "2026-12-30T08:00:00.000Z");
      }),
    });
    const result = await runTakesJob(d);
    expect(d.digest).toHaveBeenCalledTimes(1);
    expect(d.failed).not.toHaveBeenCalled();
    expect(disposed).toEqual(["a"]);
    expect(result).toMatchObject({ ok: false, quotaUntil: "2026-12-30T08:00:00.000Z" });
  });

  it("records a failed episode, tries the next, and waits longer after each failure", async () => {
    const { d } = deps([episode("a", { attempts: 1 }), episode("b")], 0, {
      digest: vi.fn(async (e: QueuedEpisode) => {
        if (e.id === "a") throw new Error("answered outside the schema");
        return digest;
      }),
    });
    const result = await runTakesJob(d);
    expect(d.failed).toHaveBeenCalledWith(
      expect.objectContaining({ id: "a" }),
      "answered outside the schema",
      new Date(NOW + 4 * 3_600_000).toISOString(),
    );
    expect(d.save).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(false);
    expect(result.episodes).toEqual([
      { id: "a", ok: false, error: "answered outside the schema" },
      { id: "b", ok: true, takes: 1 },
    ]);
  });

  it("skips episodes too long to digest for good, without spending a request", async () => {
    const { d } = deps([episode("long", { durationSeconds: 4 * 3600 }), episode("b")], 0);
    const result = await runTakesJob(d, { perRun: 1, perDay: 12, maxMinutes: 150 });
    expect(d.failed).toHaveBeenCalledWith(
      expect.objectContaining({ id: "long" }),
      expect.any(String),
      "9999-01-01T00:00:00Z",
    );
    expect(d.digest).toHaveBeenCalledTimes(1);
    expect(result.ok).toBe(true);
  });

  it("does nothing during a live window: every episode waits, neither done nor failed", async () => {
    const until = "2026-12-29T14:30:00.000Z";
    const { d } = deps([episode("a"), episode("long", { durationSeconds: 4 * 3600 })], 0, {
      liveUntil: vi.fn(async () => until),
    });
    const result = await runTakesJob(d);
    expect(d.download).not.toHaveBeenCalled();
    expect(d.digest).not.toHaveBeenCalled();
    expect(d.save).not.toHaveBeenCalled();
    expect(d.failed).not.toHaveBeenCalled();
    expect(result).toMatchObject({ ok: true, episodes: [], liveUntil: until });
  });

  it("stops before the next episode when a live window starts during the run", async () => {
    const until = "2026-12-29T14:30:00.000Z";
    const liveUntil = vi.fn<() => Promise<string | undefined>>().mockResolvedValueOnce(undefined);
    liveUntil.mockResolvedValue(until);
    const { d } = deps([episode("a"), episode("b"), episode("c")], 0, { liveUntil });
    const result = await runTakesJob(d);
    expect(vi.mocked(d.save).mock.calls.map((c) => c[0].id)).toEqual(["a"]);
    expect(d.failed).not.toHaveBeenCalled();
    expect(result).toMatchObject({ ok: true, episodes: [{ id: "a", ok: true }], liveUntil: until });
  });
});

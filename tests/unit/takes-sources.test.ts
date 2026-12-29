import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MEDIA_SOURCES, TAKES_SOURCES } from "@/features/brief/sources";
import { sourceRun } from "@/features/brief/store";
import { runDetail } from "@/features/brief/takes/job";

const sql = readFileSync("supabase/migrations/0018_commentator_takes.sql", "utf8");
const job = readFileSync("scripts/digest-takes.mts", "utf8");

describe("the shows with takes", () => {
  it("are podcasts, with Stephen A. Smith's shows and Brian Windhorst's among them", () => {
    expect(TAKES_SOURCES.every((s) => s.kind === "podcast" && /^[a-z0-9-]{2,40}$/.test(s.id))).toBe(true);
    expect(TAKES_SOURCES.map((s) => s.id)).toEqual(
      expect.arrayContaining(["first-take", "straight-shooter", "hoop-collective"]),
    );
    // YouTube is listed, never digested.
    expect(MEDIA_SOURCES.filter((s) => s.kind === "video" && s.takes)).toEqual([]);
    expect(MEDIA_SOURCES.find((s) => s.id === "yt-stephen-a")?.feed).toContain("UC2OREBiIbDChxvmDeg30Bsg");
  });

  it("keep their source ids unique", () => {
    expect(new Set(MEDIA_SOURCES.map((s) => s.id)).size).toBe(MEDIA_SOURCES.length);
  });
});

describe("the takes migration", () => {
  it("has every function the job calls, open to the token holder only", () => {
    for (const fn of ["takes_queue", "save_episode_takes", "episode_takes_failed"]) {
      expect(job).toContain(`"${fn}"`);
      expect(sql).toContain(`create or replace function public.${fn}(`);
    }
    expect(sql.match(/perform private\.check_brief_writer\(token\);/g)).toHaveLength(3);
    expect(sql).toContain("security invoker");
  });

  it("records the run the way the news job reads runs back", () => {
    // brief_ingest_state returns every run's detail to the news job, which parses each entry as a source run.
    const detail = runDetail(
      {
        ok: false,
        waiting: 3,
        room: 2,
        quotaUntil: "2026-12-30T08:00:00.000Z",
        episodes: [
          { id: "hoop-collective:7751bcda", ok: true, takes: 6 },
          { id: "first-take:aab0e50a", ok: false, error: "quota" },
        ],
      },
      "2026-12-29T12:00:00.000Z",
    );
    expect(Object.keys(detail)).toEqual(["queue", "hoop-collective:7751bcda", "first-take:aab0e50a"]);
    for (const run of Object.values(detail)) expect(sourceRun.parse(run)).toEqual(run);
    expect(job).toContain("runDetail(result, started)");
  });
});

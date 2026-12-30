import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AUDIO_MAX_BYTES,
  freeSlot,
  noteSchema,
  phaseSchema,
  readStyle,
  RECORDING_BITS_PER_SECOND,
  RECORDING_MAX_SECONDS,
  SHORTLIST_MAX,
  styleSchema,
} from "@/features/postgame/inputs";
import { POSTGAME_LIMITS } from "@/features/postgame/quota";

const sql = readFileSync("supabase/migrations/0019_postgame_interviews.sql", "utf8");

describe("the shortlist limit", () => {
  it("gives the first free slot of three, none when full", () => {
    expect(SHORTLIST_MAX).toBe(3);
    expect(freeSlot([])).toBe(1);
    expect(freeSlot([1, 3])).toBe(2);
    expect(freeSlot([2, 1, 3])).toBeUndefined();
  });

  it("is held by the database: three slots per team, one player each", () => {
    expect(sql).toContain(`slot smallint not null check (slot between 1 and ${SHORTLIST_MAX})`);
    expect(sql).toContain("unique (session_id, team_id, slot)");
    expect(sql).toContain("primary key (session_id, player_id)");
  });
});

describe("post-game limits and rules in the database", () => {
  it("shows the limits the database enforces", () => {
    expect(sql).toContain(
      `select case run_kind when 'questions' then ${POSTGAME_LIMITS.questions.perHour} else ${POSTGAME_LIMITS.translate.perHour} end,`,
    );
    expect(sql).toContain(
      `case run_kind when 'questions' then ${POSTGAME_LIMITS.questions.perDay} else ${POSTGAME_LIMITS.translate.perDay} end;`,
    );
    expect(POSTGAME_LIMITS.transcribe).toEqual(POSTGAME_LIMITS.translate);
  });

  it("claims a checkpoint once per team and refunds only turned-away runs with nothing written", () => {
    expect(sql).toMatch(
      /create unique index postgame_runs_checkpoint on public\.postgame_runs \(session_id, checkpoint, team_id\)\s+where kind = 'questions' and trigger = 'checkpoint';/,
    );
    const refund = sql.slice(sql.indexOf("function public.refund_postgame_run"));
    expect(refund).toContain("r.started_at > now() - interval '2 minutes'");
    expect(refund).toContain("not exists (select 1 from public.postgame_question_sets q where q.run_id = r.id)");
  });

  it("keeps notes append-only and runs out of clients' hands", () => {
    expect(sql).toContain("grant select, insert on public.postgame_notes to authenticated;");
    expect(sql).not.toMatch(/grant [^;]*(update|delete)[^;]* on public\.postgame_notes to authenticated/);
    expect(sql).toContain("grant select on public.postgame_runs to authenticated;");
    // Every personal table: hers alone, while she is allowlisted.
    for (const table of ["sessions", "shortlist", "notes", "runs", "question_sets", "translations"]) {
      expect(sql).toContain(`alter table public.postgame_${table} enable row level security;`);
    }
    expect(sql).toContain("alter table public.interview_styles enable row level security;");
    expect(sql.match(/public\.is_email_allowed\(auth\.jwt\(\) ->> 'email'\)/g)!.length).toBeGreaterThan(14);
  });
});

describe("post-game inputs", () => {
  it("takes a note of 1 to 500 characters", () => {
    expect(noteSchema.safeParse({ gameId: "401910209", body: "  Bench on its feet  " }).data?.body).toBe(
      "Bench on its feet",
    );
    expect(noteSchema.safeParse({ gameId: "401910209", body: "   " }).success).toBe(false);
    expect(noteSchema.safeParse({ gameId: "4019x", body: "x" }).success).toBe(false);
    expect(noteSchema.safeParse({ gameId: "1", body: "x".repeat(501) }).success).toBe(false);
  });

  it("needs a player and team for PR's pick", () => {
    expect(phaseSchema.safeParse({ gameId: "1", phase: "confirmed", teamId: "21", playerId: "3136193" }).success).toBe(
      true,
    );
    expect(phaseSchema.safeParse({ gameId: "1", phase: "confirmed" }).success).toBe(false);
    expect(phaseSchema.safeParse({ gameId: "1", phase: "fallback" }).success).toBe(true);
    expect(phaseSchema.safeParse({ gameId: "1", phase: "later" }).success).toBe(false);
  });

  it("reads a style, with defaults for what is missing", () => {
    expect(readStyle(null)).toEqual({ description: "", examples: [] });
    expect(readStyle({ description: "Warm", examples: [{ question: "What did it mean?" }] })).toEqual({
      description: "Warm",
      examples: [{ context: "", question: "What did it mean?", answer: "" }],
    });
    expect(styleSchema.safeParse({ examples: [{ question: "" }] }).success).toBe(false);
    expect(styleSchema.safeParse({ examples: Array(21).fill({ question: "Q?" }) }).success).toBe(false);
  });

  it("keeps the longest recording well under a request's 4.5 MB", () => {
    const bytes = (RECORDING_MAX_SECONDS * RECORDING_BITS_PER_SECOND) / 8;
    expect(bytes).toBeLessThan(1.5 * 1024 * 1024);
    expect(AUDIO_MAX_BYTES).toBeLessThan(4.5 * 1000 * 1000);
  });
});

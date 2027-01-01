import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AUDIO_MAX_BYTES,
  freeSlot,
  noteSchema,
  doneSchema,
  generateSchema,
  interviewTeamSchema,
  prPickSchema,
  translateSchema,
  readStyle,
  RECORDING_BITS_PER_SECOND,
  RECORDING_MAX_SECONDS,
  SHORTLIST_MAX,
  styleSchema,
} from "@/features/postgame/inputs";
import { POSTGAME_LIMITS } from "@/features/postgame/quota";

// 0019 made the tables; 0021 reshaped them for round 2 on a database that already had rows.
const created = readFileSync("supabase/migrations/0019_postgame_interviews.sql", "utf8");
const reshaped = readFileSync("supabase/migrations/0021_postgame_round_two.sql", "utf8");
const sql = `${created}\n${reshaped}`;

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

  it("claims a key moment once (one run for both teams) and refunds only turned-away runs with nothing written", () => {
    expect(sql).toMatch(
      /create unique index postgame_runs_checkpoint on public\.postgame_runs \(session_id, checkpoint\)\s+where kind = 'questions' and trigger = 'checkpoint';/,
    );
    expect(reshaped).toContain("check ((kind = 'questions') = (trigger is not null and checkpoint is not null));");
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

  it("takes PR's pick to set or drop (or none), the team to interview (or none), finishing, and Generate's insisting", () => {
    expect(prPickSchema.safeParse({ gameId: "1", set: { teamId: "21", playerId: "3136193" } }).success).toBe(true);
    expect(prPickSchema.safeParse({ gameId: "1", drop: "3136193" }).success).toBe(true);
    expect(prPickSchema.safeParse({ gameId: "1" }).success).toBe(true);
    expect(prPickSchema.safeParse({ gameId: "1", set: { teamId: "21" } }).success).toBe(false);
    expect(prPickSchema.safeParse({ gameId: "1", drop: "Booker" }).success).toBe(false);
    // One on each team only when the page showed a close game.
    expect(prPickSchema.parse({ gameId: "1", set: { teamId: "21", playerId: "3136193" } }).two).toBe(false);
    expect(prPickSchema.parse({ gameId: "1", set: { teamId: "21", playerId: "3136193" }, two: true }).two).toBe(true);
    expect(
      prPickSchema.safeParse({ gameId: "1", set: { teamId: "21", playerId: "3136193" }, two: "yes" }).success,
    ).toBe(false);
    expect(interviewTeamSchema.safeParse({ gameId: "1", teamId: "9" }).success).toBe(true);
    expect(interviewTeamSchema.safeParse({ gameId: "1", teamId: "Suns" }).success).toBe(false);
    expect(doneSchema.safeParse({ gameId: "1", done: true }).success).toBe(true);
    expect(generateSchema.parse({})).toEqual({ force: false });
    expect(generateSchema.parse({ force: true })).toEqual({ force: true });
    // PR's new pick (or both picks): his questions only.
    expect(generateSchema.parse({ players: ["3136193"] })).toEqual({ force: false, players: ["3136193"] });
    expect(generateSchema.safeParse({ players: [] }).success).toBe(false);
    expect(generateSchema.safeParse({ players: ["1", "2", "3"] }).success).toBe(false);
    expect(translateSchema.safeParse({ source: "Hi.", pendingId: "not-a-uuid" }).success).toBe(false);
    expect(
      translateSchema.safeParse({ source: "Hi.", pendingId: "6f1c7f0e-8a6b-4d2a-9a51-1f0a7c3b2d11" }).success,
    ).toBe(true);
  });

  it("keeps only the 2 newest sets of each player and team, and pending answers to translate later", () => {
    const prune = sql.slice(sql.indexOf("function private.prune_postgame_question_sets"));
    expect(prune).toContain("limit 2");
    expect(prune).toContain("q.player_id is not distinct from new.player_id");
    expect(sql).toContain(
      "create trigger postgame_question_sets_keep_two after insert on public.postgame_question_sets",
    );
    expect(sql).toContain("status text not null default 'done' check (status in ('done', 'pending'))");
    expect(sql).toContain(
      "grant update (status, zh, paragraphs, model, player_id) on public.postgame_translations to authenticated;",
    );
  });

  it("moves 0019's rows over: finished interviews, one claim per key moment, the 2 newest sets", () => {
    expect(reshaped).toContain("set done_at = updated_at, done_by = 'user'\n  where phase = 'done';");
    expect(reshaped).toContain("update public.postgame_runs set trigger = 'manual' where trigger = 'confirm';");
    // Duplicate claims become her own runs before the unique index, so nothing (and no usage) is lost.
    expect(reshaped.indexOf("(o.started_at, o.id) < (r.started_at, r.id)")).toBeLessThan(
      reshaped.indexOf("create unique index postgame_runs_checkpoint"),
    );
    expect(reshaped).toMatch(/where q\.id = ranked\.id and ranked\.n > 2;/);
    expect(reshaped).toContain("drop function public.start_postgame_run(uuid, text, text, text, text, text);");
  });

  it("finishes interviews by itself 2 hours after the final, with the brief writer's token only", () => {
    const end = sql.slice(sql.indexOf("function public.end_postgame_game"));
    expect(end).toContain("perform private.check_brief_writer(token);");
    expect(end).toContain("ended <= now() - interval '2 hours'");
    expect(end).toContain("done_by = 'auto'");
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

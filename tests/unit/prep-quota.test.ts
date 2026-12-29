import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PREPS_PER_DAY, PREPS_PER_HOUR } from "@/features/prep/quota";

const sql = readFileSync("supabase/migrations/0013_pregame_preps.sql", "utf8");

describe("prep rate limit", () => {
  it("shows the limits the database enforces", () => {
    expect(sql).toContain(`hour_left := greatest(0, ${PREPS_PER_HOUR} - hour_used);`);
    expect(sql).toContain(`day_left := greatest(0, ${PREPS_PER_DAY} - day_used);`);
    // When none are left, the next run frees up when the oldest runs over the limit leave the window.
    expect(sql).toContain(`order by r.started_at offset hour_used - ${PREPS_PER_HOUR} limit 1`);
    expect(sql).toContain(`order by r.started_at offset day_used - ${PREPS_PER_DAY} limit 1`);
  });

  it("counts runs apart from preps, so deleting a prep gives no run back", () => {
    expect(sql).toMatch(/insert into public\.pregame_prep_runs \(user_id\) values \(uid\);/);
    expect(sql).toMatch(/from public\.pregame_prep_runs r\s+where r\.user_id = uid/);
  });

  it("lets no one write runs or preps directly, or under another's name", () => {
    expect(sql).toContain("revoke all on public.pregame_prep_runs from anon, authenticated;");
    expect(sql).toContain("revoke all on public.pregame_preps from anon, authenticated;");
    expect(sql).not.toMatch(/grant [^;]*insert[^;]* on public\.pregame_preps to authenticated/);
    // One run at a time per person, so two requests can't both take the last one.
    expect(sql).toContain("pg_advisory_xact_lock");
  });
});

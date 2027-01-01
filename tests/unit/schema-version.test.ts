import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  expectedVersion,
  fetchSchemaVersion,
  FIRST_VERSIONED,
  MIGRATIONS_DIR,
  migrationsIn,
  missingMigrations,
  readMigrations,
  recordedVersion,
} from "../../scripts/lib/schema-version.mjs";

const migrations = readMigrations();
const sql = (file: string) => readFileSync(join(MIGRATIONS_DIR, file), "utf8");

describe("the migrations in the repository", () => {
  it("are all named NNNN_name.sql, each number once", () => {
    const sqlFiles = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql"));
    expect(migrations.map((m) => m.file)).toEqual(sqlFiles.sort());
    const numbers = migrations.map((m) => m.version);
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it(`record their own number as their last statement from ${FIRST_VERSIONED} on`, () => {
    const versioned = migrations.filter((m) => m.version >= FIRST_VERSIONED);
    expect(versioned.length).toBeGreaterThan(0);
    for (const { file, version } of versioned)
      expect({ file, recorded: recordedVersion(sql(file)) }).toEqual({ file, recorded: version });
  });

  it("make the code need the highest one, which records itself", () => {
    const highest = migrations[migrations.length - 1];
    expect(expectedVersion(migrations)).toBe(highest.version);
    expect(highest.version).toBeGreaterThanOrEqual(FIRST_VERSIONED);
    expect(recordedVersion(sql(highest.file))).toBe(expectedVersion(migrations));
  });

  it("start versioning with the schema_version function", () => {
    const first = migrations.find((m) => m.version === FIRST_VERSIONED);
    expect(first?.file).toBe("0032_schema_version.sql");
    expect(sql(first!.file)).toMatch(/create or replace function public\.schema_version\(\) returns integer/);
    expect(sql(first!.file)).toMatch(/grant execute on function public\.schema_version\(\) to anon/);
  });

  it("follow the template's last statement", () => {
    const template = readFileSync("supabase/migration-template.sql", "utf8").replace("(NNNN)", "(41)");
    expect(recordedVersion(template)).toBe(41);
  });
});

describe("recordedVersion", () => {
  const bump = (n: number) =>
    `insert into public.applied_migrations (version) values (${n}) on conflict (version) do nothing;`;

  it("reads the bump at the end, comments and blank lines after it aside", () => {
    expect(recordedVersion(`create table x ();\n\n-- Schema version\n${bump(33)}\n\n-- done\n`)).toBe(33);
    expect(
      recordedVersion(
        `create table x ();\nINSERT INTO public.applied_migrations(version) VALUES (34)\n  ON CONFLICT (version) DO NOTHING`,
      ),
    ).toBe(34);
  });

  it("refuses a file with no bump, or with statements after it", () => {
    expect(recordedVersion("create table x ();")).toBeUndefined();
    expect(recordedVersion(`${bump(33)}\ncreate table x ();`)).toBeUndefined();
    expect(recordedVersion(`insert into public.applied_migrations (version) values (33);`)).toBeUndefined();
  });

  it("takes the last bump", () => {
    expect(recordedVersion(`${bump(32)}\n${bump(33)}`)).toBe(33);
  });
});

describe("missing migrations", () => {
  const list = migrationsIn(["0031_a.sql", "0033_c.sql", "0032_b.sql", "README.md", "0030_x.sql.bak"]);

  it("reads the files in order, ignoring others", () => {
    expect(list.map((m) => m.version)).toEqual([31, 32, 33]);
    expect(expectedVersion(list)).toBe(33);
  });

  it("are the ones above the database's version", () => {
    expect(missingMigrations(list, 31).map((m) => m.file)).toEqual(["0032_b.sql", "0033_c.sql"]);
    expect(missingMigrations(list, 33)).toEqual([]);
  });
});

describe("fetchSchemaVersion", () => {
  const answer = (status: number, body: unknown) => async () =>
    new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  const ask = (fetch: () => Promise<Response>) =>
    fetchSchemaVersion("https://example.supabase.co", "sb_publishable_x", { fetch });

  it("reads the number", async () => {
    await expect(ask(answer(200, 33))).resolves.toEqual({ version: 33, hasFunction: true });
  });

  it("counts a database without the function as before the first versioned migration", async () => {
    const missing = {
      code: "PGRST202",
      message: "Could not find the function public.schema_version without parameters in the schema cache",
    };
    await expect(ask(answer(404, missing))).resolves.toEqual({ version: FIRST_VERSIONED - 1, hasFunction: false });
  });

  it("fails on anything else, so the gate never passes without an answer", async () => {
    await expect(ask(answer(401, { message: "Invalid API key" }))).rejects.toThrow(/HTTP 401/);
    await expect(ask(answer(200, null))).rejects.toThrow(/HTTP 200/);
    await expect(ask(answer(503, "<html>down</html>"))).rejects.toThrow(/HTTP 503/);
  });

  it("asks with the publishable key, a POST to the RPC", async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    await fetchSchemaVersion("https://example.supabase.co", "sb_publishable_x", {
      fetch: async (url: URL, init: RequestInit) => {
        seen = { url: String(url), init };
        return new Response("32");
      },
    });
    expect(seen?.url).toBe("https://example.supabase.co/rest/v1/rpc/schema_version");
    expect(seen?.init.method).toBe("POST");
    expect((seen?.init.headers as Record<string, string>).apikey).toBe("sb_publishable_x");
  });
});

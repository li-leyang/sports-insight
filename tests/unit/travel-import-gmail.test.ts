import { readFileSync } from "node:fs";
import { afterEach, describe, expect, test, vi } from "vitest";
import { open, seal, tokenKey } from "@/features/travel-import/gmail/secret-box";
import { syncAccount, type GmailSetup } from "@/features/travel-import/gmail/sync";

const key = Buffer.alloc(32, 7);

describe("sealed refresh tokens", () => {
  test("round trip, and a different key or a changed byte fails", () => {
    const sealed = seal("1//refresh-token", key);
    expect(sealed).toMatch(/^v1\./);
    expect(sealed).not.toContain("refresh");
    expect(open(sealed, key)).toBe("1//refresh-token");
    expect(() => open(sealed, Buffer.alloc(32, 8))).toThrow();
    const [v, iv, tag, body] = sealed.split(".");
    // Flip one bit of the decoded body (editing a base64 letter could leave the bytes as they were).
    const bytes = Buffer.from(body, "base64url");
    bytes[0] ^= 1;
    const flipped = `${v}.${iv}.${tag}.${bytes.toString("base64url")}`;
    expect(() => open(flipped, key)).toThrow();
  });

  test("the key must be 32 bytes", () => {
    expect(tokenKey(undefined)).toBeUndefined();
    expect(() => tokenKey(Buffer.alloc(16).toString("base64"))).toThrow(/32 bytes/);
  });
});

const raw = (file: string) => Buffer.from(readFileSync(`tests/fixtures/travel-emails/${file}`)).toString("base64url");

/** Google, faked: a token endpoint and a mailbox with a history. */
function fakeGoogle(opts: {
  mailbox: Record<string, string>;
  added: string[];
  grant?: "ok" | "revoked";
  expired?: boolean;
  /** Ids Gmail lists but then can't find: deleted since, or a draft it replaced. */
  gone?: string[];
}) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input);
      calls.push(url.pathname + url.search);
      const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
      if (url.pathname === "/token") {
        return opts.grant === "revoked" ? json({ error: "invalid_grant" }, 400) : json({ access_token: "at" });
      }
      const path = url.pathname.replace("/gmail/v1/users/me/", "");
      if (path === "profile") return json({ emailAddress: "me@gmail.test", historyId: "900" });
      if (path === "history") {
        return opts.expired
          ? json({}, 404)
          : json({ history: opts.added.map((id) => ({ messagesAdded: [{ message: { id } }] })), historyId: "950" });
      }
      if (path === "messages") {
        return json({ messages: [...Object.keys(opts.mailbox), ...(opts.gone ?? [])].map((id) => ({ id })) });
      }
      const id = path.replace("messages/", "");
      if (opts.gone?.includes(id))
        return json({ error: { code: 404, message: "Requested entity was not found." } }, 404);
      const file = opts.mailbox[id];
      if (url.searchParams.get("format") === "metadata") {
        const from = /^From: (.+)$/m.exec(readFileSync(`tests/fixtures/travel-emails/${file}`, "utf8"))![1];
        return json({ labelIds: ["INBOX"], payload: { headers: [{ name: "From", value: from }] } });
      }
      return json({ raw: raw(file) });
    }),
  );
  return calls;
}

/** The database, faked: records each function call and answers like the real ones. */
function fakeDb(known: string[] = []) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const db = {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args });
      if (fn === "travel_sync_claim_gmail") return { data: true, error: null };
      if (fn === "travel_sync_known") return { data: known, error: null };
      if (fn === "travel_sync_import") return { data: { id: "x", duplicate: false }, error: null };
      return { data: null, error: null };
    },
  };
  return { db, calls };
}

const account = (over: Partial<Parameters<typeof syncAccount>[1]> = {}) => ({
  user_id: "u1",
  email: "me@gmail.test",
  refresh_token_enc: seal("refresh", key),
  history_id: "800",
  status: "active" as const,
  last_synced_at: null,
  backfilled_at: "2027-01-01T00:00:00Z",
  ...over,
});

function setup(db: unknown): GmailSetup {
  process.env.GOOGLE_MOCK_URL = "https://google.test";
  return { client: { clientId: "c", clientSecret: "s" }, key, syncToken: "tok", db: db as GmailSetup["db"] };
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.GOOGLE_MOCK_URL;
});

describe("Gmail sync", () => {
  test("reads only new mail from airlines and hotels, skips what's known, then moves the history on", async () => {
    fakeGoogle({
      mailbox: { a: "united-booking.eml", b: "marriott-booking.eml", c: "united-newsletter.eml" },
      added: ["a", "b"],
    });
    const { db, calls } = fakeDb(["b"]);
    const result = await syncAccount(setup(db), account());
    expect(result).toEqual({ imported: 1, failed: 0, more: false });
    const imports = calls.filter((c) => c.fn === "travel_sync_import");
    expect(imports).toHaveLength(1);
    expect(imports[0].args).toMatchObject({
      p_token: "tok",
      p_user: "u1",
      p_status: "imported",
      p_message: { collector: "gmail", collector_ref: "a", message_id: "<20270104151244.N7QX2B.booking@united.com>" },
    });
    expect(calls.at(-1)).toEqual({
      fn: "travel_sync_finish_gmail",
      args: expect.objectContaining({ p_history_id: "950", p_backfilled: true, p_status: "active", p_error: null }),
    });
  });

  test("the first sync looks back a year with the sender search", async () => {
    const google = fakeGoogle({ mailbox: { a: "delta-booking.eml" }, added: [] });
    const { db, calls } = fakeDb();
    await syncAccount(setup(db), account({ backfilled_at: null }));
    expect(google.some((c) => c.startsWith("/gmail/v1/users/me/messages?") && c.includes("newer_than%3A1y"))).toBe(
      true,
    );
    expect(calls.filter((c) => c.fn === "travel_sync_import")).toHaveLength(1);
  });

  test("a message deleted after Gmail listed it is skipped, not a failure of the whole sync", async () => {
    fakeGoogle({ mailbox: { a: "united-booking.eml" }, added: ["draft-1", "a"], gone: ["draft-1"] });
    const { db, calls } = fakeDb();
    const result = await syncAccount(setup(db), account());
    expect(result).toEqual({ imported: 1, failed: 0, more: false });
    expect(calls.at(-1)).toEqual({
      fn: "travel_sync_finish_gmail",
      args: expect.objectContaining({ p_history_id: "950", p_status: "active", p_error: null }),
    });
  });

  test("a message gone between the search and reading it is skipped on the first sync too", async () => {
    fakeGoogle({ mailbox: { a: "delta-booking.eml" }, added: [], gone: ["deleted-1"] });
    const { db, calls } = fakeDb();
    const result = await syncAccount(setup(db), account({ history_id: null, backfilled_at: null }));
    expect(result).toEqual({ imported: 1, failed: 0, more: false });
    expect(calls.at(-1)?.args).toMatchObject({ p_backfilled: true, p_status: "active", p_error: null });
  });

  test("an expired history id falls back to searching the last month", async () => {
    const google = fakeGoogle({ mailbox: { a: "delta-booking.eml" }, added: [], expired: true });
    const { db, calls } = fakeDb();
    await syncAccount(setup(db), account());
    expect(google.some((c) => c.includes("newer_than%3A30d"))).toBe(true);
    expect(calls.at(-1)?.args).toMatchObject({ p_history_id: "900" });
  });

  test("a revoked grant marks the link for reconnecting instead of failing every run", async () => {
    fakeGoogle({ mailbox: {}, added: [], grant: "revoked" });
    const { db, calls } = fakeDb();
    await syncAccount(setup(db), account());
    expect(calls.at(-1)).toEqual({
      fn: "travel_sync_finish_gmail",
      args: expect.objectContaining({ p_status: "needs_reconnect", p_history_id: null }),
    });
  });
});
